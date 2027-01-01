import { ProfilePhotoDialog } from './ProfilePhotoDialog';
import { useRequestLease } from '@/hooks/useRequestLease';
import { useState, useRef, useEffect, useCallback } from "react";
import { useAuth } from "@/contexts/AuthContext";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";
import { Progress } from "@/components/ui/progress";
import { toast } from "sonner";
import {
  User,
  Camera,
  Upload,
  Save,
  Loader2,
  X,
  Check,
  AlertCircle,
  ShieldCheck,
  Link as LinkIcon,
} from "lucide-react";
import api, {ApiError} from "@/lib/api";

interface UserProfile {
  id?: number;
  entity_code?: string;
  first_name: string;
  last_name: string;
  email: string;
  phone?: string;
  avatar?: string;
  bio?: string;
  title?: string;
}

export const UserAccountSettings = () => {
  const { user, currentSchoolId, refreshUser } = useAuth();
  const userId = user?.id;
  const scope = `${userId ?? 'anonymous'}:${currentSchoolId}`;
  const begin = useRequestLease(scope);
  const [profileScope, setProfileScope] = useState('');
  const [profileError, setProfileError] = useState('');
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [loading, setLoading] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [photoUncertain, setPhotoUncertain] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [isSaving, setIsSaving] = useState(false);
  const [centralStatus, setCentralStatus] = useState<'loading'|'linked'|'unlinked'|'error'>('loading');
  const [linkingCentral, setLinkingCentral] = useState(false);

  const [profile, setProfile] = useState<UserProfile>({
    first_name: user?.first_name || "",
    last_name: user?.last_name || "",
    email: user?.email || "",
    phone: "",
    avatar: user?.avatar || "",
    bio: "",
    title: "",
  });

  const [previewImage, setPreviewImage] = useState<string>(user?.avatar || "");
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [photoDialog, setPhotoDialog] = useState<{ source: string; editing: boolean; owned?: boolean } | null>(null);
  const [isEditing, setIsEditing] = useState(false);

  const fetchUserProfile = useCallback(async (preserveEdits = false) => {
    if (!userId) return;
    const lease = begin();
    if (!lease.current()) return;
    setPhotoDialog(null); setLoading(true); setProfileError('');
    try {
      const response = await api.getUserProfile<UserProfile>(userId, lease.signal);
      const loaded = response.data;
      if (!lease.current()) return;
      setProfile(current => preserveEdits ? { ...current, avatar: loaded.avatar } : loaded); setProfileScope(scope); setPreviewImage('');
      if (loaded.avatar) {
        const url = new URL(loaded.avatar, window.location.origin);
        if (url.origin !== window.location.origin) throw new Error('External avatar download refused');
        const image = await fetch(url, {signal: lease.signal, headers:{Authorization:`Bearer ${api.getToken()}`}});
        if (!image.ok) throw new Error('Avatar download failed');
        const blob = await image.blob();
        if (lease.current()) setPreviewImage(URL.createObjectURL(blob));
      }
      if (lease.current()) { setPhotoUncertain(false); setSelectedFile(null); }
    } catch (error) {
      if (lease.current()) { setProfileScope(scope); setProfileError(error instanceof Error ? error.message : 'Failed to load profile'); }
    } finally {
      if (lease.current()) setLoading(false);
      lease.finish();
    }
  }, [userId, begin, scope]);
  useEffect(() => {
    setSelectedFile(null); setPreviewImage(''); setPhotoDialog(null); setIsEditing(false); setUploading(false); setPhotoUncertain(false); setIsSaving(false); setUploadProgress(0);
    void fetchUserProfile();
  }, [fetchUserProfile]);
  useEffect(() => {
    if (!userId) return;
    const lease=begin('central-status');setCentralStatus('loading');
    void api.request<{linked:boolean;issuer:string|null}>('/auth/ieosuia/status',{signal:lease.signal})
      .then(response=>{if(lease.current())setCentralStatus(response.data.linked?'linked':'unlinked');})
      .catch(()=>{if(lease.current())setCentralStatus('error');})
      .finally(()=>lease.finish());
    return ()=>lease.cancel();
  },[userId,begin]);
  useEffect(() => () => { if (previewImage.startsWith('blob:')) URL.revokeObjectURL(previewImage); }, [previewImage]);

  useEffect(() => () => {
    if (photoDialog?.owned) URL.revokeObjectURL(photoDialog.source);
  }, [photoDialog]);

  const handleImageSelect = (event: React.ChangeEvent<HTMLInputElement>) => {
    if (uploading || isSaving || photoUncertain) return;
    const file = event.target.files?.[0];
    if (!file) return;
    event.currentTarget.value = '';

    // Validate file type
    const validTypes = ["image/jpeg", "image/png", "image/gif", "image/webp"];
    if (!validTypes.includes(file.type)) {
      toast.error("Please upload a valid image file (JPG, PNG, GIF, WebP)");
      return;
    }

    // Validate file size (max 5MB)
    if (file.size > 5 * 1024 * 1024) {
      toast.error("Image file must be less than 5MB");
      return;
    }

    setPhotoDialog({ source: URL.createObjectURL(file), editing: true, owned: true });
  };

  const handleUploadImage = async () => {
    if (!selectedFile || uploading || isSaving || photoUncertain) return;

    const lease = begin('upload');
    if (!lease.current()) return;
    setUploading(true);
    setUploadProgress(0);

    try {
      // Create FormData for file upload
      const formData = new FormData();
      formData.append("file", selectedFile);
      formData.append("entity_type", "user");
      formData.append("entity_id", String(user?.id));
      formData.append("file_category", "profile");
      formData.append("access_level", "private");
      formData.append("user_id", user?.id?.toString() || "");

      // Upload to API
      const response = await api.uploadUserAvatar(userId!, formData, lease.signal);

      if (!lease.current()) return;
      setUploadProgress(100);
      void refreshUser?.();

      if (response.success && typeof response.data?.url === 'string' && new RegExp(`^/api/users/${userId}/avatar/[0-9]+$`).test(response.data.url)) {
        toast.success("Profile photo saved");
        setProfile(current => ({ ...current, avatar: response.data?.url }));
        setSelectedFile(null);
      } else {
        setPhotoUncertain(true);
      }
    } catch (error) {
      if (lease.current()) {
        const unknownOutcome = !(error instanceof ApiError) || error.status >= 500 ||
          (typeof error.data === 'object' && error.data !== null && 'outcome' in error.data && error.data.outcome === 'OUTCOME_UNKNOWN');
        setPhotoUncertain(unknownOutcome);
        if (!unknownOutcome) toast.error(error instanceof Error ? error.message : 'Profile photo was not accepted');
      }
    } finally {
      if (lease.current()) setUploading(false);
      lease.finish();
    }
  };

  const handleCancelImageChange = () => {
    setPhotoDialog(null);
    setSelectedFile(null);
    void fetchUserProfile();
    if (fileInputRef.current) {
      fileInputRef.current.value = "";
    }
  };

  const handleSaveProfile = async () => {
    if (photoUncertain) return;
    if (!profile.first_name || !profile.last_name || !profile.email) {
      toast.error("First name, last name, and email are required");
      return;
    }

    const lease = begin('save');
    if (!lease.current()) return;
    setIsSaving(true);
    try {
      const response = await api.updateUserProfile(user?.id || 0, {
        first_name: profile.first_name,
        last_name: profile.last_name,
        email: profile.email,
        phone: profile.phone,
        bio: profile.bio,
        title: profile.title,
        avatar: profile.avatar,
      });

      if (!lease.current()) return;
      if (response.success) {
        toast.success("Profile updated successfully");
        setIsEditing(false);
      } else {
        toast.error(response.message || "Failed to update profile");
      }
    } catch (error) {
      if (lease.current()) toast.error("Failed to save profile");
    } finally {
      if (lease.current()) setIsSaving(false);
      lease.finish();
    }
  };

  const linkCentralAuth = async () => {
    if(linkingCentral||centralStatus==='linked')return;
    const lease=begin('central-link');setLinkingCentral(true);
    try{
      const response=await api.request<{linked:boolean;issuer?:string;authorization_url?:string}>('/auth/ieosuia/link-start',{method:'POST',signal:lease.signal});
      if(!lease.current())return;
      if(response.data.linked){setCentralStatus('linked');return;}
      if(!response.data.authorization_url)throw new Error('IEOSUIA Auth did not return a secure continuation URL.');
      const target=new URL(response.data.authorization_url,window.location.origin);
      const local=window.location.hostname==='127.0.0.1'||window.location.hostname==='localhost';
      const allowed=target.origin==='https://auth.ieosuia.com'||(local&&['127.0.0.1','localhost'].includes(target.hostname));
      if(!allowed)throw new Error('The IEOSUIA Auth continuation URL was refused.');
      window.location.assign(target.toString());
    }catch(error){if(lease.current())toast.error(error instanceof Error?error.message:'Unable to start IEOSUIA Auth linking');}
    finally{if(lease.current())setLinkingCentral(false);lease.finish();}
  };

  const getInitials = () => {
    return `${profile.first_name?.[0] || "U"}${profile.last_name?.[0] || "A"}`.toUpperCase();
  };

  if (!userId) return null;
  if (profileScope === scope && profileError) return <div role="alert">{profileError}<Button onClick={() => void fetchUserProfile(photoUncertain)}>Retry profile</Button></div>;
  if (loading || profileScope !== scope) {
    return (
      <div className="space-y-6">
        <Card>
          <CardHeader>
            <div className="h-8 w-32 bg-gray-200 rounded animate-pulse" />
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="h-10 w-full bg-gray-200 rounded animate-pulse" />
            <div className="h-10 w-full bg-gray-200 rounded animate-pulse" />
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2"><ShieldCheck className="h-5 w-5"/>IEOSUIA Auth</CardTitle>
          <CardDescription>Use one verified identity to sign in to Academixy and other authorized IEOSUIA applications.</CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div><Badge variant={centralStatus==='linked'?'default':'secondary'}>{centralStatus==='loading'?'Checking…':centralStatus==='linked'?'Connected':centralStatus==='error'?'Status unavailable':'Not connected'}</Badge><p className="mt-2 text-sm text-muted-foreground">Your school roles and permissions remain managed by Academixy.</p></div>
          {centralStatus!=='linked'&&<Button type="button" variant="outline" disabled={linkingCentral||centralStatus==='loading'} onClick={()=>void linkCentralAuth()}><LinkIcon className="mr-2 h-4 w-4"/>{linkingCentral?'Opening secure sign-in…':'Connect IEOSUIA Auth'}</Button>}
        </CardContent>
      </Card>
      {/* Profile Picture Card */}
      <Card data-tour="profile-picture">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Camera className="w-5 h-5" />
            Profile Picture
          </CardTitle>
          <CardDescription>
            View, crop or replace your profile picture.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-6">
          <div className="flex flex-col md:flex-row items-center gap-6">
            {/* Current Avatar */}
            <div className="flex flex-col items-center gap-4">
              <button type="button" disabled={!previewImage} aria-label="View profile picture"
                onClick={() => setPhotoDialog({ source: previewImage, editing: false })}
                className="rounded-full focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary disabled:cursor-default">
              <Avatar className="w-32 h-32 border-4 border-primary/20">
                <AvatarImage src={previewImage} />
                <AvatarFallback className="text-2xl bg-primary/10 text-primary">
                  {getInitials()}
                </AvatarFallback>
              </Avatar>
              </button>
              <div className="text-center">
                <p className="text-sm font-medium text-muted-foreground">
                  {profile.first_name} {profile.last_name}
                </p>
                <p className="text-xs text-muted-foreground">{profile.email}</p>
              </div>
            </div>

            {/* Upload Section */}
            <div className="flex-1 space-y-4">
              {photoUncertain && (
                <div role="alert" className="space-y-2">
                  <p>We could not confirm whether your photo was saved. Reload your current photo before trying again.</p>
                  <Button variant="outline" onClick={() => void fetchUserProfile(true)}>Reload current photo</Button>
                </div>
              )}
              {selectedFile ? (
                <div className="space-y-4">
                  <div className="p-4 bg-blue-50 border border-blue-200 rounded-lg">
                    <p className="text-sm text-blue-800">
                      <span className="font-medium">Ready to upload:</span> {selectedFile.name}
                    </p>
                    <p className="text-xs text-blue-600 mt-1">
                      {(selectedFile.size / 1024).toFixed(2)} KB
                    </p>
                  </div>

                  {uploading && (
                    <div className="space-y-2">
                      <div className="flex justify-between text-sm">
                        <span>Uploading...</span>
                        <span>{uploadProgress}%</span>
                      </div>
                      <Progress value={uploadProgress} />
                    </div>
                  )}

                  <div className="flex gap-2">
                    <Button
                      onClick={handleUploadImage}
                      disabled={uploading || isSaving || photoUncertain}
                      className="gap-2"
                    >
                      {uploading ? (
                        <>
                          <Loader2 className="w-4 h-4 animate-spin" />
                          Uploading...
                        </>
                      ) : (
                        <>
                          <Upload className="w-4 h-4" />
                          Save profile picture
                        </>
                      )}
                    </Button>
                    <Button
                      variant="outline"
                      onClick={handleCancelImageChange}
                      disabled={uploading || isSaving || photoUncertain}
                      className="gap-2"
                    >
                      <X className="w-4 h-4" />
                      Cancel
                    </Button>
                  </div>
                </div>
              ) : (
                <button type="button"
                  onClick={() => fileInputRef.current?.click()}
                  disabled={uploading || isSaving || photoUncertain}
                  className="w-full border-2 border-dashed border-gray-300 rounded-lg p-6 text-center cursor-pointer hover:border-gray-400 transition disabled:opacity-50"
                >
                  <Camera className="w-8 h-8 mx-auto text-gray-400 mb-2" />
                  <p className="text-sm font-medium text-gray-700">
                    Click to upload a new picture
                  </p>
                  <p className="text-xs text-gray-500 mt-1">
                    JPG, PNG, GIF or WebP (max 5MB)
                  </p>
                  <p className="text-xs text-gray-500">Up to 4096 x 4096 pixels. Animated images use the first frame.</p>
                </button>
              )}

              <input
                ref={fileInputRef}
                type="file"
                accept="image/jpeg,image/png,image/gif,image/webp"
                aria-label="Choose profile photo"
                disabled={uploading || isSaving || photoUncertain}
                onChange={handleImageSelect}
                className="hidden"
              />
            </div>
          </div>
        </CardContent>
      </Card>

      {photoDialog && profileScope === scope && <ProfilePhotoDialog
        source={photoDialog.source}
        editing={photoDialog.editing}
        canCrop={!uploading && !isSaving && !photoUncertain}
        onEdit={() => setPhotoDialog(current => current && { ...current, editing: true })}
        onClose={() => setPhotoDialog(null)}
        onCrop={file => {
          if (!photoDialog || profileScope !== scope) return;
          setSelectedFile(file);
          setPreviewImage(URL.createObjectURL(file));
          setPhotoDialog(null);
        }}
      />}

      {/* Profile Information Card */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <User className="w-5 h-5" />
            Personal Information
          </CardTitle>
          <CardDescription>
            Update your profile information
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-6">
          {/* Display Mode */}
          {!isEditing ? (
            <div className="space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <Label className="text-xs text-muted-foreground mb-1">
                    First Name
                  </Label>
                  <p className="text-sm font-medium">{profile.first_name}</p>
                </div>
                <div>
                  <Label className="text-xs text-muted-foreground mb-1">
                    Last Name
                  </Label>
                  <p className="text-sm font-medium">{profile.last_name}</p>
                </div>
              </div>

              <div>
                <Label className="text-xs text-muted-foreground mb-1">
                  Email
                </Label>
                <p className="text-sm font-medium">{profile.email}</p>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <Label className="text-xs text-muted-foreground mb-1">
                    Phone
                  </Label>
                  <p className="text-sm font-medium">
                    {profile.phone || "Not provided"}
                  </p>
                </div>
                <div>
                  <Label className="text-xs text-muted-foreground mb-1">
                    Title/Position
                  </Label>
                  <p className="text-sm font-medium">
                    {profile.title || "Not provided"}
                  </p>
                </div>
              </div>

              {profile.bio && (
                <div>
                  <Label className="text-xs text-muted-foreground mb-1">
                    Bio
                  </Label>
                  <p className="text-sm">{profile.bio}</p>
                </div>
              )}

              <Button
                onClick={() => setIsEditing(true)}
                className="gap-2"
              >
                <User className="w-4 h-4" />
                Edit Information
              </Button>
            </div>
          ) : (
            /* Edit Mode */
            <div className="space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <Label htmlFor="first_name">First Name *</Label>
                  <Input
                    id="first_name"
                    value={profile.first_name}
                    onChange={(e) =>
                      setProfile({ ...profile, first_name: e.target.value })
                    }
                    placeholder="Enter first name"
                  />
                </div>
                <div>
                  <Label htmlFor="last_name">Last Name *</Label>
                  <Input
                    id="last_name"
                    value={profile.last_name}
                    onChange={(e) =>
                      setProfile({ ...profile, last_name: e.target.value })
                    }
                    placeholder="Enter last name"
                  />
                </div>
              </div>

              <div>
                <Label htmlFor="email">Email *</Label>
                <Input
                  id="email"
                  type="email"
                  value={profile.email}
                  onChange={(e) =>
                    setProfile({ ...profile, email: e.target.value })
                  }
                  placeholder="Enter email"
                />
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <Label htmlFor="phone">Phone</Label>
                  <Input
                    id="phone"
                    value={profile.phone || ""}
                    onChange={(e) =>
                      setProfile({ ...profile, phone: e.target.value })
                    }
                    placeholder="Enter phone number"
                  />
                </div>
                <div>
                  <Label htmlFor="title">Title/Position</Label>
                  <Input
                    id="title"
                    value={profile.title || ""}
                    onChange={(e) =>
                      setProfile({ ...profile, title: e.target.value })
                    }
                    placeholder="e.g., Senior Teacher"
                  />
                </div>
              </div>

              <div>
                <Label htmlFor="bio">Bio</Label>
                <textarea
                  id="bio"
                  value={profile.bio || ""}
                  onChange={(e) =>
                    setProfile({ ...profile, bio: e.target.value })
                  }
                  placeholder="Tell us about yourself"
                  className="w-full px-3 py-2 border border-gray-300 rounded-md text-sm resize-none h-24"
                />
              </div>

              <div className="flex gap-2 pt-4 border-t">
                <Button
                  onClick={handleSaveProfile}
                  disabled={isSaving || uploading || photoUncertain}
                  className="gap-2"
                >
                  {isSaving ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      Saving...
                    </>
                  ) : (
                    <>
                      <Save className="w-4 h-4" />
                      Save Changes
                    </>
                  )}
                </Button>
                <Button
                  variant="outline"
                  onClick={() => {
                    setIsEditing(false);
                    fetchUserProfile();
                  }}
                  disabled={isSaving || uploading}
                >
                  Cancel
                </Button>
              </div>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Account Information Card */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <AlertCircle className="w-5 h-5" />
            Account Information
          </CardTitle>
          <CardDescription>
            View your account details
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <Label className="text-xs text-muted-foreground mb-1">
                Account ID
              </Label>
              <p className="text-sm font-mono">{user?.id || "N/A"}</p>
            </div>
            <div>
              <Label className="text-xs text-muted-foreground mb-1">
                Role
              </Label>
              <Badge variant="outline" className="capitalize">
                {user?.role || "User"}
              </Badge>
            </div>
          </div>

          <Separator />

          <div className="p-3 bg-amber-50 border border-amber-200 rounded-lg">
            <p className="text-sm text-amber-800">
              <span className="font-medium">Note:</span> To change your password or email, please use the security settings.
            </p>
          </div>
        </CardContent>
      </Card>
    </div>
  );
};
