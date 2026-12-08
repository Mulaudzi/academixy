import { useAuth } from '@/contexts/AuthContext';
import { canAct, canOpen } from '@/config/navigationAccess';
import {useEffect,useState} from 'react';
import {MessageCircle,Send,Mail,Zap,Library,CheckCircle,BookOpen,HelpCircle,FileText} from 'lucide-react';
import {Link} from 'react-router-dom';
import {DashboardLayout} from '@/components/dashboard/DashboardLayout';
import {Card,CardContent,CardHeader,CardTitle} from '@/components/ui/card';
import {Button} from '@/components/ui/button';
import {SmsPortalLink} from '@/components/communications/SmsPortalLink';
import {PageErrorBoundary} from '@/components/errors/PageErrorBoundary';
import api from '@/lib/api';

export default function CommunicationsHub(){
 const { user } = useAuth();
 const[deliveryEnabled,setDeliveryEnabled]=useState(false);
 useEffect(()=>{let current=true;api.getCommunicationDeliveryStatus().then(response=>{if(current)setDeliveryEnabled(response.data.enabled);}).catch(()=>{if(current)setDeliveryEnabled(false);});return()=>{current=false;};},[]);
 const deliveryText=deliveryEnabled?'Provider delivery enabled':'Draft and review only';
 const features=[
  {icon:MessageCircle,title:'Contacts',description:'Manage school-scoped contacts and groups.',href:'/communications/contacts',color:'from-blue-500 to-blue-600',status:'Available'},
  {icon:Send,title:'SMS Campaigns',description:deliveryEnabled?'Prepare and send targeted SMS campaigns.':'Prepare and review SMS campaigns without sending.',href:'/communications/campaigns',color:'from-purple-500 to-purple-600',status:deliveryText},
  {icon:Mail,title:'Email Campaigns',description:deliveryEnabled?'Prepare and send targeted email campaigns.':'Prepare and review email campaigns without sending.',href:'/communications/campaigns',color:'from-green-500 to-green-600',status:deliveryText},
  {icon:FileText,title:'Templates',description:'Create reusable SMS and email content with approved placeholders.',href:'/dashboard/templates',color:'from-amber-500 to-amber-600',status:'Available'},
  ...(deliveryEnabled?[{icon:Zap,title:'Credits & Wallet',description:'Review provider credit balances and transactions.',href:'/communications/credits',color:'from-orange-500 to-orange-600',status:'Provider enabled'}]:[]),
  {icon:Library,title:'Library',description:'Manage school resources, books, and downloadable materials.',href:'/communications/library',color:'from-indigo-500 to-indigo-600',status:'Available'},
  {icon:CheckCircle,title:'Profile Setup',description:'Review and complete the school profile.',href:'/communications/profile-setup',color:'from-pink-500 to-pink-600',status:'Available'},
  {icon:BookOpen,title:'Onboarding',description:'Use guided tutorials that retain context across pages.',href:'/communications/onboarding',color:'from-teal-500 to-teal-600',status:'Available'},
  {icon:HelpCircle,title:'Help & Support',description:'Get contextual guidance and product help.',href:'/help-center',color:'from-cyan-500 to-cyan-600',status:'Always available'},
 ];
 const actions=[
  {href:'/communications/contacts',icon:'👥',label:'Manage contacts'},
  {href:'/dashboard/templates',icon:'📝',label:'Create template', permission:'templates.create'},
  {href:'/communications/campaigns',icon:'📨',label:'Prepare campaign', permission:'campaigns.manage'},
  {href:'/communications/library',icon:'📚',label:'Open digital library'},
 ];
 return <PageErrorBoundary pageName="Communications Hub"><DashboardLayout><div className="space-y-6">
  <div><h1 className="font-display text-3xl font-bold">Communications Hub</h1><p className="mt-1 text-muted-foreground">Manage internal communication data and prepare reviewed SMS/email campaigns from one workspace.</p><div className="mt-4 flex flex-wrap gap-3"><SmsPortalLink />{canOpen(user, '/communications/contacts')&&<Button variant="outline" asChild><Link to="/communications/contacts"><MessageCircle className="mr-2 h-4 w-4"/>Get started</Link></Button>}<Button variant="outline" asChild><Link to="/help-center">Learn more</Link></Button></div></div>
  <div role="status" className={`rounded-lg border p-4 text-sm ${deliveryEnabled?'border-green-300 bg-green-50 text-green-950':'border-amber-300 bg-amber-50 text-amber-950'}`}><strong>{deliveryText}.</strong> Contacts, templates, campaign drafts, tutorials, resources, and internal chat remain available. {!deliveryEnabled&&'External SMS/email sending and credit settlement stay disabled until provider release checks pass.'}</div>
  <Card><CardHeader><CardTitle className="text-lg">Quick actions</CardTitle></CardHeader><CardContent><div className="grid grid-cols-2 gap-4 md:grid-cols-4">{actions.filter(action=>canOpen(user,action.href)&&(!action.permission||canAct(user,action.permission))).map(action=><Button key={action.href} variant="outline" asChild className="h-auto flex-col py-4"><Link to={action.href}><span className="mb-2 text-2xl">{action.icon}</span><span className="text-sm">{action.label}</span></Link></Button>)}</div></CardContent></Card>
  <section><h2 className="mb-6 font-display text-2xl font-bold">Core features</h2><div className="grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-4">{features.filter(feature=>canOpen(user,feature.href)).map(feature=>{const Icon=feature.icon;return <Card key={feature.title} className="overflow-hidden transition hover:shadow-lg"><Link to={feature.href} className="block h-full"><div className={`flex h-24 items-center justify-center bg-gradient-to-br ${feature.color}`}><Icon size={32} className="text-white"/></div><CardContent className="p-4"><h3 className="mb-2 font-semibold">{feature.title}</h3><p className="mb-3 text-sm text-muted-foreground">{feature.description}</p><p className="text-xs font-medium text-primary">{feature.status}</p></CardContent></Link></Card>;})}</div></section>
  <Card className="border-blue-200 bg-blue-50"><CardContent className="p-6"><h3 className="mb-3 font-semibold text-blue-900">Safe communication workflow</h3><p className="text-sm text-blue-800">Organize contacts, create approved templates, prepare a campaign, review its recipients and content, then send only after the provider is enabled and the final release checks have passed.</p></CardContent></Card>
 </div></DashboardLayout></PageErrorBoundary>;
}
