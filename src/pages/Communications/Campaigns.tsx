import { useAuth } from '@/contexts/AuthContext';
import { canAct } from '@/config/navigationAccess';
import { toast } from "sonner";
import { useConfirmAction } from "@/components/ui/confirm-action";
import React, { useState, useEffect } from 'react';
import { Send, Eye, BarChart3, Trash2, Copy } from 'lucide-react';
import { api } from '@/lib/api';
import { DashboardLayout } from '@/components/dashboard/DashboardLayout';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { PageErrorBoundary } from '@/components/errors/PageErrorBoundary';
import { PageLoadingFallback } from '@/components/errors/PageLoadingFallback';
import {useSuggestionShortcut} from '@/hooks/useSuggestionShortcut';

interface Campaign {
  id: number;
  name: string;
  campaign_type: 'sms' | 'email' | 'both';
  status: 'draft' | 'scheduled' | 'sending' | 'sent' | 'failed';
  recipient_count: number;
  sent_count: number;
  opened_count: number;
  created_at: string;
  send_rate?: number;
  open_rate?: number;
  subject?: string;
  message?: string;
}

interface CampaignAnalytics extends Campaign {failed_count?:number;clicked_count?:number;click_rate?:number;cost_total?:number;}

interface ContactGroup {
  id: number;
  name: string;
  member_count: number;
}

export default function CampaignBuilder() {
  const { user } = useAuth();
  const canManage = canAct(user, 'campaigns.manage');
  const canSend = canAct(user, 'campaigns.send');
  const confirmAction = useConfirmAction();
  const [campaigns, setCampaigns] = useState<Campaign[]>([]);
  const [groups, setGroups] = useState<ContactGroup[]>([]);
  const [loading, setLoading] = useState(false);
  const [deliveryEnabled,setDeliveryEnabled]=useState(false);
  const [deliveryChannels,setDeliveryChannels]=useState({sms:false,email:false});
  const [analytics,setAnalytics]=useState<CampaignAnalytics|null>(null);
  const [showBuilder, setShowBuilder] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [sendingCampaignId, setSendingCampaignId] = useState<number|null>(null);
  const [deletingCampaignId, setDeletingCampaignId] = useState<number|null>(null);
  const [duplicatingCampaignId, setDuplicatingCampaignId] = useState<number|null>(null);
  const duplicateAbort = React.useRef<AbortController|null>(null);
  const [selectedTab, setSelectedTab] = useState<'sms' | 'email' | 'both'>('email');
  const [selectedGroups, setSelectedGroups] = useState<number[]>([]);
  const [formData, setFormData] = useState({
    name: '',
    subject: '',
    message: '',
  });
  const applySuggestion=React.useCallback((field:string,value:string)=>setFormData(current=>field==='title'?{...current,name:value}:field==='subject'?{...current,subject:value}:field==='content'?{...current,message:value}:current),[]);
  const suggestion=useSuggestionShortcut('campaign',{title:formData.name,subject:formData.subject,content:formData.message,type:selectedTab},applySuggestion,showBuilder&&!isSubmitting);

  useEffect(() => {
    fetchData();
    return () => duplicateAbort.current?.abort();
  }, []);

  const openNewCampaign = () => {
    if (isSubmitting) return;
    duplicateAbort.current?.abort();
    setDuplicatingCampaignId(null);
    setSelectedTab('email');
    setFormData({name:'',subject:'',message:''});
    setSelectedGroups([]);
    setShowBuilder(true);
  };

  const fetchData = async () => {
    setLoading(true);
    try {
      const [campaignsRes,groupsRes,delivery]=await Promise.all([
        api.get<{campaigns: Campaign[]}>('/campaigns'),
        api.get<{groups: ContactGroup[]}>('/contact-groups'),
        api.getCommunicationDeliveryStatus(),
      ]);
      setCampaigns(campaignsRes.data?.campaigns || []);
      setGroups(groupsRes.data?.groups || []);
      setDeliveryEnabled(delivery.data.enabled);
      setDeliveryChannels(delivery.data.channels);
    } catch (error) {
      console.error('Error fetching data:', error);
    } finally {
      setLoading(false);
    }
  };

  const handleCreateCampaign = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmitting) return;
    if (selectedGroups.length === 0) {
      toast('Please select at least one group');
      return;
    }

    setIsSubmitting(true);
    try {
      const response = await api.post<{id: number}>('/campaigns', {
        campaign_type: selectedTab,
        name: formData.name,
        subject: selectedTab === 'sms' ? undefined : formData.subject,
        message: formData.message,
        group_ids: selectedGroups,
      });

      try {
        await api.post(`/campaigns/${response.data.id}/prepare-recipients`);
        toast('Campaign draft and recipients prepared.');
      } catch (error) {
        console.error('Error preparing campaign recipients:', error);
        toast('The campaign draft was saved, but its recipients could not be prepared. Review the draft before trying again.');
      }
      
      setShowBuilder(false);
      setFormData({ name: '', subject: '', message: '' });
      setSelectedGroups([]);
      await fetchData();
    } catch (error) {
      console.error('Error creating campaign:', error);
      toast('Unable to confirm that the campaign was created. Refresh the campaign list before submitting a replacement.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const canDeliver=(type:Campaign['campaign_type'])=>deliveryEnabled&&(type==='both'?(deliveryChannels.sms&&deliveryChannels.email):deliveryChannels[type]);
  const handleSendCampaign = async (campaignId: number,type:Campaign['campaign_type']) => {
    if(sendingCampaignId!==null)return;
    if(!canDeliver(type)){toast(`The configured providers cannot deliver this ${type} campaign. You can continue reviewing the draft.`);return;}
    if (await confirmAction({ title: 'Send campaign?', description: 'This queues delivery to the campaignâ€™s prepared recipients.', action: 'Send campaign' }) && sendingCampaignId === null && canDeliver(type)) {
      setSendingCampaignId(campaignId);
      try {
        await api.post(`/campaigns/${campaignId}/send`);
        toast('Campaign queued for sending.');
        await fetchData();
      } catch (error) {
        console.error('Error sending campaign:', error);
        toast('Unable to confirm that the campaign was queued. Refresh before trying again.');
      } finally {
        setSendingCampaignId(null);
      }
    }
  };

  const handleViewAnalytics=async(campaignId:number)=>{
    try{const response=await api.get<{analytics:CampaignAnalytics}>(`/campaigns/${campaignId}/analytics`);setAnalytics(response.data.analytics);}
    catch(error){console.error('Error loading campaign analytics:',error);toast('Unable to load campaign analytics.');}
  };

  const handleDuplicate=async(campaignId:number)=>{
    if(duplicatingCampaignId!==null||isSubmitting)return;
    duplicateAbort.current?.abort();
    const controller=new AbortController();
    duplicateAbort.current=controller;
    setDuplicatingCampaignId(campaignId);
    try{
      const response=await api.get<{campaign:Campaign}>(`/campaigns/${campaignId}`,{signal:controller.signal}),campaign=response.data.campaign;
      if(controller.signal.aborted)return;
      setSelectedTab(campaign.campaign_type);setFormData({name:`${campaign.name} copy`,subject:campaign.subject??'',message:campaign.message??''});setSelectedGroups([]);setShowBuilder(true);
    }catch(error){if(!controller.signal.aborted){console.error('Error duplicating campaign:',error);toast('Unable to prepare a campaign copy.');}}
    finally{if(duplicateAbort.current===controller){duplicateAbort.current=null;setDuplicatingCampaignId(null);}}
  };

  const handleDelete=async(campaignId:number)=>{
    if(deletingCampaignId!==null||sendingCampaignId!==null)return;
    if(!await confirmAction({ title: 'Delete campaign draft?', description: 'The draft and its prepared recipients will be removed.', action: 'Delete draft', destructive: true }))return;
    setDeletingCampaignId(campaignId);
    try{await api.delete(`/campaigns/${campaignId}`);await fetchData();}
    catch(error){console.error('Error deleting campaign:',error);toast('Unable to delete this campaign.');}
    finally{setDeletingCampaignId(null);}
  };

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'draft':
        return 'bg-slate-100 text-slate-700';
      case 'scheduled':
        return 'bg-blue-100 text-blue-700';
      case 'sending':
        return 'bg-yellow-100 text-yellow-700';
      case 'sent':
        return 'bg-green-100 text-green-700';
      case 'failed':
        return 'bg-red-100 text-red-700';
      default:
        return 'bg-slate-100 text-slate-700';
    }
  };

  const getCampaignTypeIcon = (type: string) => {
    switch (type) {
      case 'sms':
        return '💬';
      case 'email':
        return '📧';
      case 'both':
        return '📨';
      default:
        return '📬';
    }
  };

  if (loading && campaigns.length === 0) {
    return <PageLoadingFallback title="Campaigns" />;
  }

  return (
    <PageErrorBoundary pageName="Campaigns">
      <DashboardLayout>
        <div className="space-y-6">
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <h1 className="font-display text-3xl font-bold text-foreground">Campaigns</h1>
            <p className="text-muted-foreground mt-1">Create and manage SMS and email campaigns</p>
          </div>
          {canManage && <Button
            variant="gold"
            disabled={isSubmitting||duplicatingCampaignId!==null}
            onClick={openNewCampaign}
          >
            <Send className="w-4 h-4 mr-2" /> New Campaign
          </Button>}
        </div>
        {!deliveryEnabled&&<div role="status" className="rounded-lg border border-amber-300 bg-amber-50 p-4 text-sm text-amber-950">Campaign drafting and recipient preparation are available. External delivery is disabled, so drafts cannot be sent yet.</div>}

        {/* Stats */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <Card className="border-border">
            <CardContent className="p-6">
              <p className="text-muted-foreground text-sm mb-2">Total Campaigns</p>
            <p className="text-3xl font-bold text-foreground">{campaigns.length}</p>
            </CardContent>
          </Card>
          <Card className="border-border">
            <CardContent className="p-6">
              <p className="text-muted-foreground text-sm mb-2">Sent</p>
              <p className="text-3xl font-bold text-success">{campaigns.filter(c => c.status === 'sent').length}</p>
            </CardContent>
          </Card>
          <Card className="border-border">
            <CardContent className="p-6">
              <p className="text-muted-foreground text-sm mb-2">Total Recipients</p>
              <p className="text-3xl font-bold text-foreground">{campaigns.reduce((sum, c) => sum + c.sent_count, 0)}</p>
            </CardContent>
          </Card>
          <Card className="border-border">
            <CardContent className="p-6">
              <p className="text-muted-foreground text-sm mb-2">Avg Open Rate</p>
              <p className="text-3xl font-bold text-primary">
                {campaigns.length > 0 ? (campaigns.reduce((sum, c) => sum + (c.open_rate || 0), 0) / campaigns.length).toFixed(1) : 0}%
              </p>
            </CardContent>
          </Card>
        </div>

        {/* Campaigns Table */}
        <div className="bg-white rounded-xl shadow-sm border border-slate-200 overflow-hidden">
          <table className="w-full">
            <thead className="bg-slate-50 border-b border-slate-200">
              <tr>
                <th className="px-6 py-3 text-left text-sm font-semibold text-slate-700">Campaign</th>
                <th className="px-6 py-3 text-left text-sm font-semibold text-slate-700">Type</th>
                <th className="px-6 py-3 text-left text-sm font-semibold text-slate-700">Status</th>
                <th className="px-6 py-3 text-left text-sm font-semibold text-slate-700">Recipients</th>
                <th className="px-6 py-3 text-left text-sm font-semibold text-slate-700">Analytics</th>
                <th className="px-6 py-3 text-right text-sm font-semibold text-slate-700">Actions</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={6} className="px-6 py-8 text-center text-slate-500">
                    Loading campaigns...
                  </td>
                </tr>
              ) : campaigns.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-6 py-8 text-center text-slate-500">
                    No campaigns yet. Create your first campaign!
                  </td>
                </tr>
              ) : (
                campaigns.map(campaign => (
                  <tr key={campaign.id} className="border-t border-slate-200 hover:bg-slate-50 transition">
                    <td className="px-6 py-4">
                      <div className="font-medium text-slate-900">{campaign.name}</div>
                      <div className="text-sm text-slate-600">{new Date(campaign.created_at).toLocaleDateString()}</div>
                    </td>
                    <td className="px-6 py-4">
                      <span className="text-2xl">{getCampaignTypeIcon(campaign.campaign_type)}</span>
                    </td>
                    <td className="px-6 py-4">
                      <span className={`px-2 py-1 rounded-full text-xs font-medium ${getStatusColor(campaign.status)}`}>
                        {campaign.status.charAt(0).toUpperCase() + campaign.status.slice(1)}
                      </span>
                    </td>
                    <td className="px-6 py-4">
                      <div className="font-medium text-slate-900">{campaign.sent_count}/{campaign.recipient_count}</div>
                      <div className="text-sm text-slate-600">
                        {campaign.recipient_count > 0 ? ((campaign.sent_count / campaign.recipient_count) * 100).toFixed(0) : 0}% sent
                      </div>
                    </td>
                    <td className="px-6 py-4">
                      <div className="text-sm">
                        <div className="flex items-center gap-1 text-blue-600">
                          <Eye size={16} /> {campaign.opened_count} opens
                        </div>
                        {campaign.send_rate && (
                          <div className="text-slate-600">{campaign.send_rate.toFixed(1)}% sent</div>
                        )}
                      </div>
                    </td>
                    <td className="px-6 py-4 text-right">
                      <div className="flex justify-end gap-2">
                        {canSend && canDeliver(campaign.campaign_type) && campaign.status === 'draft' && (
                          <button
                            onClick={() => handleSendCampaign(campaign.id,campaign.campaign_type)}
                            disabled={!canDeliver(campaign.campaign_type)||sendingCampaignId!==null||deletingCampaignId!==null}
                            className="p-2 hover:bg-slate-100 rounded-lg transition text-green-600 disabled:cursor-not-allowed disabled:opacity-40"
                            title={canDeliver(campaign.campaign_type)?'Queue for the campaign worker':'Required delivery provider is unavailable'}
                          >
                            <Send size={16} />
                          </button>
                        )}
                        <button onClick={()=>void handleViewAnalytics(campaign.id)} className="p-2 hover:bg-slate-100 rounded-lg transition text-slate-600" title="View analytics">
                          <BarChart3 size={16} />
                        </button>
                        {canManage && <><button disabled={isSubmitting||sendingCampaignId!==null||deletingCampaignId!==null||duplicatingCampaignId!==null} onClick={()=>void handleDuplicate(campaign.id)} className="p-2 hover:bg-slate-100 rounded-lg transition text-slate-600 disabled:cursor-not-allowed disabled:opacity-40" title="Duplicate as a reviewed draft">
                          <Copy size={16} />
                        </button>
                        <button disabled={deletingCampaignId!==null||sendingCampaignId!==null} onClick={()=>void handleDelete(campaign.id)} className="p-2 hover:bg-slate-100 rounded-lg transition text-red-600 disabled:cursor-not-allowed disabled:opacity-40" title="Delete">
                          <Trash2 size={16} />
                        </button></>}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {analytics&&<div role="dialog" aria-label="Campaign analytics" className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"><Card className="w-full max-w-lg"><CardHeader><CardTitle>{analytics.name} analytics</CardTitle></CardHeader><CardContent className="space-y-4"><div className="grid grid-cols-2 gap-3 text-sm"><p>Recipients: <strong>{analytics.recipient_count}</strong></p><p>Sent: <strong>{analytics.sent_count}</strong></p><p>Failed: <strong>{analytics.failed_count??0}</strong></p><p>Opened: <strong>{analytics.opened_count}</strong></p><p>Send rate: <strong>{analytics.send_rate??0}%</strong></p><p>Open rate: <strong>{analytics.open_rate??0}%</strong></p><p>Click rate: <strong>{analytics.click_rate??0}%</strong></p><p>Recorded cost: <strong>R{Number(analytics.cost_total??0).toFixed(2)}</strong></p></div><div className="flex justify-end"><Button onClick={()=>setAnalytics(null)}>Close</Button></div></CardContent></Card></div>}

        {/* Campaign Builder Modal */}
        {showBuilder && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-xl shadow-lg max-w-2xl w-full max-h-screen overflow-y-auto p-6">
            <h2 className="text-2xl font-bold text-slate-900 mb-6">Create New Campaign</h2>

            {/* Campaign Type Tabs */}
            <fieldset disabled={isSubmitting} className="contents">
            <div className="flex gap-3 mb-6 border-b border-slate-200">
              {(['email', 'sms', 'both'] as const).map(type => (
                <button
                  key={type}
                  onClick={() => setSelectedTab(type)}
                  className={`px-4 py-3 font-medium transition ${
                    selectedTab === type
                      ? 'text-indigo-600 border-b-2 border-indigo-600'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {type === 'both' ? '📨 Both SMS & Email' : type === 'email' ? '📧 Email' : '💬 SMS'}
                </button>
              ))}
            </div>

            <form onSubmit={handleCreateCampaign} onKeyDown={suggestion.onKeyDown} className="space-y-6">
              {/* Campaign Name */}
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-2">Campaign Name</label>
                <input
                  data-suggestion-field="title"
                  type="text"
                  required
                  value={formData.name}
                  onChange={(e) => setFormData({...formData, name: e.target.value})}
                  placeholder="e.g., Back to School Announcement"
                  className="w-full px-4 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:border-transparent"
                />
              </div>

              {/* Email Subject (only for email campaigns) */}
              {(selectedTab === 'email' || selectedTab === 'both') && (
                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-2">Email Subject</label>
                  <input
                    data-suggestion-field="subject"
                    type="text"
                    value={formData.subject}
                    onChange={(e) => setFormData({...formData, subject: e.target.value})}
                    placeholder="Email subject line"
                    className="w-full px-4 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:border-transparent"
                  />
                </div>
              )}

              {/* Message */}
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-2">Message</label>
                <textarea
                  data-suggestion-field="content"
                  required
                  value={formData.message}
                  onChange={(e) => setFormData({...formData, message: e.target.value})}
                  placeholder={selectedTab === 'sms' ? 'SMS message (160 characters)' : 'Email message'}
                  rows={selectedTab === 'sms' ? 3 : 6}
                  className="w-full px-4 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:border-transparent"
                />
                <p className="mt-2 text-xs text-slate-600">Press Ctrl+Space in the name, subject, or message for a school-aware draft suggestion. {suggestion.message}</p>
                {selectedTab === 'sms' && (
                  <div className="text-sm text-slate-600 mt-2">
                    {formData.message.length}/160 characters
                    {Math.ceil(formData.message.length / 160) > 1 && ` (${Math.ceil(formData.message.length / 160)} SMS)`}
                  </div>
                )}
              </div>

              {/* Select Recipients */}
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-3">Select Recipients</label>
                <div className="space-y-2 max-h-48 overflow-y-auto border border-slate-300 rounded-lg p-4">
                  {groups.map(group => (
                    <label key={group.id} className="flex items-center gap-3 cursor-pointer hover:bg-slate-50 p-2 rounded">
                      <input
                        type="checkbox"
                        checked={selectedGroups.includes(group.id)}
                        onChange={(e) => {
                          if (e.target.checked) {
                            setSelectedGroups([...selectedGroups, group.id]);
                          } else {
                            setSelectedGroups(selectedGroups.filter(id => id !== group.id));
                          }
                        }}
                        className="w-4 h-4 rounded border-slate-300"
                      />
                      <div>
                        <div className="font-medium text-slate-700">{group.name}</div>
                        <div className="text-sm text-slate-600">{group.member_count} contacts</div>
                      </div>
                    </label>
                  ))}
                </div>
              </div>

              {/* Estimated Cost */}
              {selectedGroups.length > 0 && (
                <div className="bg-blue-50 p-4 rounded-lg border border-blue-200">
                  <p className="text-sm text-blue-700">
                    <strong>Estimated Cost:</strong> {selectedGroups.reduce((sum, id) => sum + (groups.find(g => g.id === id)?.member_count || 0), 0)} recipients
                  </p>
                </div>
              )}

              {/* Buttons */}
              <div className="flex gap-3 pt-4">
                <Button
                  type="submit"
                  variant="gold"
                  disabled={suggestion.busy||isSubmitting}
                  className="flex-1"
                >
                  {isSubmitting?'Saving Campaign…':'Create Campaign'}
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  disabled={isSubmitting}
                  onClick={() => {if(!isSubmitting)setShowBuilder(false);}}
                  className="flex-1"
                >
                  Cancel
                </Button>
              </div>
            </form>
            </fieldset>
          </div>
        </div>
        )}
      </div>
    </DashboardLayout>
    </PageErrorBoundary>
  );
}
