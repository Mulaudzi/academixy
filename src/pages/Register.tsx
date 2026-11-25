import { useEffect, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { motion } from "framer-motion";
import { 
  Mail, Lock, Eye, EyeOff, ArrowRight, ArrowLeft,
  Building2, Phone, MapPin, Users, Globe, BookOpen, CheckCircle2,
  AlertCircle
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useToast } from "@/hooks/use-toast";
import { api, ApiError } from "@/lib/api";
import { schoolTypeLabels, schoolTypes, type SchoolType } from "@/lib/schoolProfile";
import { REGISTRATION_PASSWORD_MIN_LENGTH, validateRegistrationField, validateRegistrationPassword } from "@/lib/registrationValidation";
import { AcademixyIcon } from "@/components/brand/AcademixyBrand";

type RegistrationType = "individual" | "group" | null;
type Step = "type-select" | "account" | "school" | "group-schools" | "review" | "success";

interface FormData {
  // Account
  email: string;
  password: string;
  confirmPassword: string;
  firstName: string;
  lastName: string;
  phone: string;

  // School (Individual)
  schoolName: string;
  schoolType: SchoolType | "";
  schoolRegistration: string;
  province: string;
  city: string;
  address: string;
  schoolPhone: string;
  schoolEmail: string;
  principalName: string;
  studentCount: string;
  yearFounded: string;
  website: string;
  
  // Group
  organizationName: string;
  numberOfSchools: string;
  groupEmail: string;
  groupPhone: string;
  groupAddress: string;
  groupCity: string;
  groupProvince: string;
  
  // Pricing
  subscriptionTier: "essential" | "prestige" | "legacy";
  billingEmail: string;
}

const provinces = [
  "Eastern Cape", "Free State", "Gauteng", "KwaZulu-Natal",
  "Limpopo", "Mpumalanga", "Northern Cape", "North West", "Western Cape"
];

const Register = () => {
  const [searchParams] = useSearchParams();
  const centralMode = searchParams.get("central") === "1";
  const navigate = useNavigate();
  const { toast } = useToast();
  const [step, setStep] = useState<Step>("type-select");
  const [registrationType, setRegistrationType] = useState<RegistrationType>(null);
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  
  const [formData, setFormData] = useState<FormData>({
    email: "",
    password: "",
    confirmPassword: "",
    firstName: "",
    lastName: "",
    phone: "",
    schoolName: "",
    schoolType: "",
    schoolRegistration: "",
    province: "",
    city: "",
    address: "",
    schoolPhone: "",
    schoolEmail: "",
    principalName: "",
    studentCount: "",
    yearFounded: "",
    website: "",
    organizationName: "",
    numberOfSchools: "1",
    groupEmail: "",
    groupPhone: "",
    groupAddress: "",
    groupCity: "",
    groupProvince: "",
    subscriptionTier: "prestige",
    billingEmail: "",
  });

  useEffect(() => {
    if (!centralMode) return;
    const controller = new AbortController();
    api.get<{email:string;first_name:string;last_name:string}>("/auth/ieosuia/signup-profile", {signal: controller.signal})
      .then(response => setFormData(current => ({...current,email:response.data.email,firstName:response.data.first_name,lastName:response.data.last_name})))
      .catch(error => { if (!controller.signal.aborted) toast({title:"Central signup expired",description:error instanceof Error?error.message:"Start signup again.",variant:"destructive"}); });
    return () => controller.abort();
  }, [centralMode, toast]);

  useEffect(() => {
    if (!centralMode) window.location.replace('/api/auth/ieosuia/start?screen_hint=signup');
  }, [centralMode]);

  const handleInputChange = (field: keyof FormData, value: string) => {
    setFormData(prev => ({ ...prev, [field]: value }));
    // Clear error for this field
    if (errors[field]) {
      setErrors(prev => ({ ...prev, [field]: "" }));
    }
  };

  const validateStep = () => {
    const newErrors: Record<string, string> = {};

    if (step === "account") {
      if (!formData.firstName.trim()) newErrors.firstName = "First name is required";
      else if (validateRegistrationField("firstName", formData.firstName)) newErrors.firstName = validateRegistrationField("firstName", formData.firstName)!;
      if (!formData.lastName.trim()) newErrors.lastName = "Last name is required";
      else if (validateRegistrationField("lastName", formData.lastName)) newErrors.lastName = validateRegistrationField("lastName", formData.lastName)!;
      if (!formData.email.trim()) newErrors.email = "Email is required";
      else if (validateRegistrationField("email", formData.email)) newErrors.email = validateRegistrationField("email", formData.email)!;
      if(!centralMode){
        const passwordError = validateRegistrationPassword(formData.password);
        if (passwordError) newErrors.password = passwordError;
        if (formData.password !== formData.confirmPassword) newErrors.confirmPassword = "Passwords do not match";
      }
      if (!formData.phone.trim()) newErrors.phone = "Phone number is required";
      else if (validateRegistrationField("phone", formData.phone)) newErrors.phone = validateRegistrationField("phone", formData.phone)!;
    }

    if (step === "school") {
      if (!formData.schoolName.trim()) newErrors.schoolName = "School name is required";
      else if (validateRegistrationField("schoolName", formData.schoolName)) newErrors.schoolName = validateRegistrationField("schoolName", formData.schoolName)!;
      if (!formData.schoolType) newErrors.schoolType = "School type is required";
      if (!formData.province) newErrors.province = "Province is required";
      if (!formData.city.trim()) newErrors.city = "City is required";
      else if (validateRegistrationField("city", formData.city)) newErrors.city = validateRegistrationField("city", formData.city)!;
      if (!formData.address.trim()) newErrors.address = "Address is required";
      else if (validateRegistrationField("address", formData.address)) newErrors.address = validateRegistrationField("address", formData.address)!;
      if (!formData.schoolPhone.trim()) newErrors.schoolPhone = "School phone is required";
      else if (validateRegistrationField("schoolPhone", formData.schoolPhone)) newErrors.schoolPhone = validateRegistrationField("schoolPhone", formData.schoolPhone)!;
      if (formData.schoolEmail && validateRegistrationField("schoolEmail", formData.schoolEmail)) newErrors.schoolEmail = validateRegistrationField("schoolEmail", formData.schoolEmail)!;
      if (!formData.principalName.trim()) newErrors.principalName = "Principal name is required";
      else if (validateRegistrationField("principalName", formData.principalName)) newErrors.principalName = validateRegistrationField("principalName", formData.principalName)!;
      if (!formData.studentCount) newErrors.studentCount = "Expected student count is required";
      if (formData.schoolRegistration && validateRegistrationField("schoolRegistration", formData.schoolRegistration)) newErrors.schoolRegistration = validateRegistrationField("schoolRegistration", formData.schoolRegistration)!;
    }

    if (step === "group-schools" && registrationType === "group") {
      if (!formData.organizationName.trim()) newErrors.organizationName = "Organization name is required";
      else if (validateRegistrationField("organizationName", formData.organizationName)) newErrors.organizationName = validateRegistrationField("organizationName", formData.organizationName)!;
      if (!formData.schoolType) newErrors.schoolType = "Primary campus type is required";
      if (!formData.numberOfSchools || parseInt(formData.numberOfSchools) < 2) {
        newErrors.numberOfSchools = "At least 2 schools expected";
      }
      if (!formData.groupProvince) newErrors.groupProvince = "Organization province is required";
      if (!formData.groupCity.trim()) newErrors.groupCity = "Organization city is required";
      else if (validateRegistrationField("groupCity", formData.groupCity)) newErrors.groupCity = validateRegistrationField("groupCity", formData.groupCity)!;
      if (!formData.groupAddress.trim()) newErrors.groupAddress = "Organization address is required";
      else if (validateRegistrationField("groupAddress", formData.groupAddress)) newErrors.groupAddress = validateRegistrationField("groupAddress", formData.groupAddress)!;
      if (!formData.groupPhone.trim()) newErrors.groupPhone = "Organization phone is required";
      else if (validateRegistrationField("groupPhone", formData.groupPhone)) newErrors.groupPhone = validateRegistrationField("groupPhone", formData.groupPhone)!;
      if (!formData.groupEmail.trim()) newErrors.groupEmail = "Organization email is required";
      else if (validateRegistrationField("groupEmail", formData.groupEmail)) newErrors.groupEmail = validateRegistrationField("groupEmail", formData.groupEmail)!;
      if (!formData.principalName.trim()) newErrors.principalName = "Primary campus principal is required";
      else if (validateRegistrationField("principalName", formData.principalName)) newErrors.principalName = validateRegistrationField("principalName", formData.principalName)!;
      if (!formData.studentCount) newErrors.studentCount = "Expected student count is required";
    }

    if (formData.yearFounded && validateRegistrationField("yearFounded", formData.yearFounded)) newErrors.yearFounded = validateRegistrationField("yearFounded", formData.yearFounded)!;
    if (formData.website && validateRegistrationField("website", formData.website)) newErrors.website = validateRegistrationField("website", formData.website)!;

    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const handleNext = () => {
    if (!validateStep()) {
      toast({
        title: "Validation Error",
        description: "Please fill in all required fields",
        variant: "destructive",
      });
      return;
    }

    if (step === "type-select") {
      if (registrationType === "individual") {
        setStep("account");
      } else if (registrationType === "group") {
        setFormData(prev => ({ ...prev, subscriptionTier: "legacy" }));
        setStep("account");
      }
    } else if (step === "account") {
      if (registrationType === "individual") {
        setStep("school");
      } else if (registrationType === "group") {
        setStep("group-schools");
      }
    } else if (step === "school") {
      setStep("review");
    } else if (step === "group-schools") {
      setStep("review");
    } else if (step === "review") {
      handleSubmit();
    }
  };

  const handleBack = () => {
    if (step === "type-select") {
      navigate("/");
    } else if (step === "account") {
      setStep("type-select");
      setRegistrationType(null);
    } else if (step === "school") {
      setStep("account");
    } else if (step === "group-schools") {
      setStep("account");
    } else if (step === "review") {
      if (registrationType === "individual") {
        setStep("school");
      } else {
        setStep("group-schools");
      }
    }
  };

  const handleSubmit = async () => {
    setIsLoading(true);

    try {
      const payload = {
        subscription_tier: formData.subscriptionTier,
        email: formData.email,
        ...(!centralMode ? {password: formData.password} : {}),
        first_name: formData.firstName,
        last_name: formData.lastName,
        phone: formData.phone,
        school_name: registrationType === "individual" ? formData.schoolName : formData.organizationName,
        school_type: formData.schoolType,
        school_registration: registrationType === "individual" ? formData.schoolRegistration.trim() || undefined : undefined,
        school_email: registrationType === "individual" ? formData.schoolEmail : formData.groupEmail,
        province: registrationType === "individual" ? formData.province : formData.groupProvince,
        city: registrationType === "individual" ? formData.city : formData.groupCity,
        address: registrationType === "individual" ? formData.address : formData.groupAddress,
        school_phone: registrationType === "individual" ? formData.schoolPhone : formData.groupPhone,
        principal_name: formData.principalName,
        student_count: formData.studentCount,
        year_founded: formData.yearFounded,
        website: formData.website,
        ...(registrationType === "group" && {
          organization_name: formData.organizationName,
          number_of_schools: parseInt(formData.numberOfSchools),
          group_email: formData.groupEmail,
          group_phone: formData.groupPhone,
          group_address: formData.groupAddress,
          group_city: formData.groupCity,
          group_province: formData.groupProvince,
        }),
      };

      const response = await api.post("/auth/register", payload);

      if (response.success) {
        setStep("success");
      }
    } catch (error) {
      if(error instanceof ApiError&&error.data&&typeof error.data==='object'&&'fields'in error.data){
        const names:Record<string,keyof FormData>={first_name:'firstName',last_name:'lastName',school_name:'schoolName',school_type:'schoolType',school_registration:'schoolRegistration',school_phone:'schoolPhone',school_email:'schoolEmail',principal_name:'principalName',student_count:'studentCount',year_founded:'yearFounded',organization_name:'organizationName',number_of_schools:'numberOfSchools',group_email:'groupEmail',group_phone:'groupPhone',group_address:'groupAddress',group_city:'groupCity',group_province:'groupProvince',billing_email:'billingEmail'};
        const fields=(error.data as {fields:Record<string,string>}).fields,next:Record<string,string>={};for(const[key,value]of Object.entries(fields))next[names[key]??key]=value;setErrors(next);
        const accountFields=['email','password','firstName','lastName','phone'];setStep(Object.keys(next).some(key=>accountFields.includes(key))?'account':registrationType==='group'?'group-schools':'school');
      }
      toast({
        title: "Registration Failed",
        description: error instanceof Error ? error.message : "Please try again",
        variant: "destructive",
      });
    } finally {
      setIsLoading(false);
    }
  };

  if (!centralMode) return (
    <main className="min-h-screen grid place-items-center bg-gradient-to-b from-stone-50 via-white to-stone-50/80 p-6">
      <section className="w-full max-w-md rounded-xl border bg-card p-8 text-center shadow-sm">
        <AcademixyIcon className="mx-auto mb-4 h-14 w-14" decorative />
        <h1 className="font-display text-2xl font-bold">Continue with IEOSUIA Auth</h1>
        <p className="mt-3 text-sm text-muted-foreground">Academixy uses one verified IEOSUIA identity. You will return here to complete your school profile.</p>
        <Button asChild className="mt-6 w-full"><a href="/api/auth/ieosuia/start?screen_hint=signup">Continue securely <ArrowRight className="ml-2 h-4 w-4" /></a></Button>
      </section>
    </main>
  );

  return (
    <div className="min-h-screen flex bg-gradient-to-b from-stone-50 via-white to-stone-50/80">
      {/* Left Side - Brand & Progress */}
      <div className="hidden lg:flex flex-1 bg-gradient-dark items-center justify-center p-8 relative overflow-hidden flex-col">
        <motion.div
          animate={{ scale: [1, 1.1, 1], opacity: [0.2, 0.3, 0.2] }}
          transition={{ duration: 8, repeat: Infinity }}
          className="absolute top-1/3 left-1/3 w-80 h-80 bg-primary/30 rounded-full blur-3xl"
        />

        <div className="relative z-10 text-center max-w-md">
          <Link to="/" className="flex items-center gap-3 mb-12 justify-center">
            <div className="w-16 h-16 rounded-xl bg-secondary flex items-center justify-center p-2 shadow-lg">
              <AcademixyIcon className="w-full h-full" decorative />
            </div>
            <span className="font-display text-3xl font-bold text-primary-foreground">Academixy</span>
          </Link>

          <h2 className="font-display text-3xl font-bold text-primary-foreground mb-4">
            Join Thousands of Schools
          </h2>
          <p className="text-primary-foreground/80 font-body mb-8">
            Start your free trial today. Set up your school management system in minutes.
          </p>

          {/* Progress Steps */}
          <div className="space-y-3">
            {[
              { step: "type-select", label: "Choose Type" },
              { step: "account", label: "Your Account" },
              { step: "school", label: registrationType === "group" ? "Organization" : "School Info" },
              { step: "group-schools", label: "School Details" },
              { step: "review", label: "Review" },
            ].map((item, idx) => (
              <div key={item.step} className="flex items-center gap-3">
                <div
                  className={`w-8 h-8 rounded-full flex items-center justify-center text-xs font-bold transition-all ${
                    step === item.step
                      ? "bg-accent text-foreground"
                      : ["type-select", "account", "school", registrationType === "group" ? "group-schools" : ""].includes(step) &&
                        ["type-select", "account", "school", "group-schools"].indexOf(item.step) <=
                          ["type-select", "account", "school", "group-schools"].indexOf(step)
                      ? "bg-success text-success-foreground"
                      : "bg-primary/30 text-primary-foreground/60"
                  }`}
                >
                  {["type-select", "account", "school", "group-schools"].indexOf(item.step) <
                  ["type-select", "account", "school", "group-schools"].indexOf(step) ? (
                    <CheckCircle2 className="w-4 h-4" />
                  ) : (
                    idx + 1
                  )}
                </div>
                <span className="text-sm font-medium text-primary-foreground/80">{item.label}</span>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Right Side - Form */}
      <div className="flex-1 flex items-center justify-center p-8">
        <motion.div
          key={step}
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5 }}
          className="w-full max-w-md"
        >
          {/* Mobile Logo */}
          <Link to="/" className="flex lg:hidden items-center gap-2 mb-6">
            <div className="w-10 h-10 rounded-lg bg-secondary flex items-center justify-center p-1">
              <AcademixyIcon className="w-full h-full" decorative />
            </div>
            <span className="font-display text-xl font-bold text-foreground">Academixy</span>
          </Link>

          {centralMode && <div className="mb-6 rounded-xl border border-emerald-300 bg-emerald-50 p-4 text-sm text-emerald-900">Your verified IEOSUIA identity is connected. Complete only the school details below; Academixy will not ask for another password.</div>}

          {/* Type Selection */}
          {step === "type-select" && (
            <>
              <h1 className="font-display text-3xl font-bold text-foreground mb-2">Get Started</h1>
              <p className="text-muted-foreground font-body mb-8">
                Are you registering for a single school or managing multiple campuses?
              </p>

              <div className="space-y-3">
                <motion.button
                  type="button"
                  whileHover={{ scale: 1.02 }}
                  aria-pressed={registrationType === "individual"}
                  onClick={() => {
                    setRegistrationType("individual");
                    setFormData(prev => ({ ...prev, subscriptionTier: "prestige" }));
                  }}
                  className={`w-full p-6 rounded-xl border-2 transition-all text-left ${registrationType === "individual" ? "border-primary bg-primary/5" : "border-border hover:border-primary hover:bg-primary/5"}`}
                >
                  <div className="flex items-start gap-4">
                    <div className="w-12 h-12 rounded-lg bg-primary/10 flex items-center justify-center flex-shrink-0">
                      <Building2 className="w-6 h-6 text-primary" />
                    </div>
                    <div>
                      <h3 className="font-display font-bold text-foreground mb-1">Single School</h3>
                      <p className="text-sm text-muted-foreground">
                        Perfect for independent schools. Choose Essential or Prestige plan.
                      </p>
                    </div>
                  </div>
                </motion.button>

                <motion.button
                  type="button"
                  whileHover={{ scale: 1.02 }}
                  aria-pressed={registrationType === "group"}
                  onClick={() => {
                    setRegistrationType("group");
                    setFormData(prev => ({ ...prev, subscriptionTier: "legacy" }));
                  }}
                  className={`w-full p-6 rounded-xl border-2 transition-all text-left ${registrationType === "group" ? "border-accent bg-accent/5" : "border-border hover:border-accent hover:bg-accent/5"}`}
                >
                  <div className="flex items-start gap-4">
                    <div className="w-12 h-12 rounded-lg bg-accent/10 flex items-center justify-center flex-shrink-0">
                      <Globe className="w-6 h-6 text-accent" />
                    </div>
                    <div>
                      <h3 className="font-display font-bold text-foreground mb-1">Multi-Campus</h3>
                      <p className="text-sm text-muted-foreground">
                        Managing multiple schools. Enterprise-grade Legacy plan.
                      </p>
                    </div>
                  </div>
                </motion.button>
              </div>

              <Button
                type="button"
                className="w-full mt-6"
                onClick={handleNext}
                disabled={!registrationType}
              >
                Continue to account details
                <ArrowRight className="w-4 h-4 ml-2" />
              </Button>

              <Link to="/" className="w-full mt-3 block">
                <Button variant="outline" className="w-full">
                  <ArrowLeft className="w-4 h-4 mr-2" />
                  Back to Home
                </Button>
              </Link>
            </>
          )}

          {/* Account Information */}
          {step === "account" && (
            <>
              <h1 className="font-display text-3xl font-bold text-foreground mb-2">Your Account</h1>
              <p className="text-muted-foreground font-body mb-8">
                {centralMode ? "Confirm your contact details. Your IEOSUIA password stays with IEOSUIA Auth." : "Create your login credentials"}
              </p>

              <form className="space-y-5">
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="block text-sm font-medium text-foreground font-body mb-2">
                      First Name *
                    </label>
                    <Input
                      value={formData.firstName}
                      onChange={(e) => handleInputChange("firstName", e.target.value)}
                      placeholder="John"
                      className={errors.firstName ? "border-destructive" : ""}
                    />
                    {errors.firstName && <p className="text-xs text-destructive mt-1">{errors.firstName}</p>}
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-foreground font-body mb-2">
                      Last Name *
                    </label>
                    <Input
                      value={formData.lastName}
                      onChange={(e) => handleInputChange("lastName", e.target.value)}
                      placeholder="Doe"
                      className={errors.lastName ? "border-destructive" : ""}
                    />
                    {errors.lastName && <p className="text-xs text-destructive mt-1">{errors.lastName}</p>}
                  </div>
                </div>

                <div>
                  <label className="block text-sm font-medium text-foreground font-body mb-2">
                    Email Address *
                  </label>
                  <div className="relative">
                    <Mail className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-muted-foreground" />
                    <Input
                      type="email"
                      value={formData.email}
                      onChange={(e) => handleInputChange("email", e.target.value)}
                      readOnly={centralMode}
                      aria-describedby={centralMode ? "central-email-note" : undefined}
                      placeholder="you@school.com"
                      className={`pl-10 ${centralMode ? "bg-muted" : ""} ${errors.email ? "border-destructive" : ""}`}
                    />
                  </div>
                  {centralMode && <p id="central-email-note" className="text-xs text-muted-foreground mt-1">Verified by IEOSUIA Auth. To use another address, restart signup with that identity.</p>}
                  {errors.email && <p className="text-xs text-destructive mt-1">{errors.email}</p>}
                </div>

                <div>
                  <label className="block text-sm font-medium text-foreground font-body mb-2">
                    Phone Number *
                  </label>
                  <div className="relative">
                    <Phone className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-muted-foreground" />
                    <Input
                      type="tel"
                      value={formData.phone}
                      onChange={(e) => handleInputChange("phone", e.target.value)}
                      placeholder="+27 21 555 0100"
                      className={`pl-10 ${errors.phone ? "border-destructive" : ""}`}
                    />
                  </div>
                  {errors.phone && <p className="text-xs text-destructive mt-1">{errors.phone}</p>}
                </div>

                {!centralMode && <div>
                  <label className="block text-sm font-medium text-foreground font-body mb-2">
                    Password *
                  </label>
                  <div className="relative">
                    <Lock className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-muted-foreground" />
                    <Input
                      type={showPassword ? "text" : "password"}
                      minLength={REGISTRATION_PASSWORD_MIN_LENGTH}
                      maxLength={1024}
                      value={formData.password}
                      onChange={(e) => handleInputChange("password", e.target.value)}
                      placeholder="••••••••"
                      className={`pl-10 pr-10 ${errors.password ? "border-destructive" : ""}`}
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword(!showPassword)}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                    >
                      {showPassword ? <EyeOff className="w-5 h-5" /> : <Eye className="w-5 h-5" />}
                    </button>
                  </div>
                  {errors.password && <p className="text-xs text-destructive mt-1">{errors.password}</p>}
                </div>}

                {!centralMode && <div>
                  <label className="block text-sm font-medium text-foreground font-body mb-2">
                    Confirm Password *
                  </label>
                  <div className="relative">
                    <Lock className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-muted-foreground" />
                    <Input
                      type={showConfirmPassword ? "text" : "password"}
                      minLength={REGISTRATION_PASSWORD_MIN_LENGTH}
                      maxLength={1024}
                      value={formData.confirmPassword}
                      onChange={(e) => handleInputChange("confirmPassword", e.target.value)}
                      placeholder="••••••••"
                      className={`pl-10 pr-10 ${errors.confirmPassword ? "border-destructive" : ""}`}
                    />
                    <button
                      type="button"
                      onClick={() => setShowConfirmPassword(!showConfirmPassword)}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                    >
                      {showConfirmPassword ? <EyeOff className="w-5 h-5" /> : <Eye className="w-5 h-5" />}
                    </button>
                  </div>
                  {errors.confirmPassword && <p className="text-xs text-destructive mt-1">{errors.confirmPassword}</p>}
                </div>}

              </form>

              <div className="flex gap-3 mt-8">
                <Button variant="outline" className="flex-1" onClick={handleBack}>
                  <ArrowLeft className="w-4 h-4 mr-2" />
                  Back
                </Button>
                <Button className="flex-1 bg-primary" onClick={handleNext}>
                  Continue
                  <ArrowRight className="w-4 h-4 ml-2" />
                </Button>
              </div>
            </>
          )}

          {/* School Information (Individual) */}
          {step === "school" && registrationType === "individual" && (
            <>
              <h1 className="font-display text-3xl font-bold text-foreground mb-2">School Information</h1>
              <p className="text-muted-foreground font-body mb-8">
                Tell us about your school
              </p>

              <form className="space-y-5 max-h-96 overflow-y-auto pr-2">
                <div>
                  <label className="block text-sm font-medium text-foreground font-body mb-2">School Type *</label>
                  <Select value={formData.schoolType} onValueChange={(value) => handleInputChange("schoolType", value)}>
                    <SelectTrigger className={errors.schoolType ? "border-destructive" : ""}><SelectValue placeholder="Select school type" /></SelectTrigger>
                    <SelectContent>{schoolTypes.map(type => <SelectItem key={type} value={type}>{schoolTypeLabels[type]}</SelectItem>)}</SelectContent>
                  </Select>
                  {errors.schoolType && <p className="text-xs text-destructive mt-1">{errors.schoolType}</p>}
                </div>
                <div>
                  <label className="block text-sm font-medium text-foreground font-body mb-2">
                    School Name *
                  </label>
                  <div className="relative">
                    <Building2 className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-muted-foreground" />
                    <Input
                      value={formData.schoolName}
                      onChange={(e) => handleInputChange("schoolName", e.target.value)}
                      placeholder="e.g., Stellenbosch Academy"
                      className={`pl-10 ${errors.schoolName ? "border-destructive" : ""}`}
                    />
                  </div>
                  {errors.schoolName && <p className="text-xs text-destructive mt-1">{errors.schoolName}</p>}
                </div>

                <div>
                  <label className="block text-sm font-medium text-foreground font-body mb-2">
                    School Registration Number
                  </label>
                  <Input
                    value={formData.schoolRegistration}
                    onChange={(e) => handleInputChange("schoolRegistration", e.target.value)}
                    placeholder="e.g., 930017962"
                    className={errors.schoolRegistration ? "border-destructive" : ""}
                  />
                  {errors.schoolRegistration && <p className="text-xs text-destructive mt-1">{errors.schoolRegistration}</p>}
                </div>

                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="block text-sm font-medium text-foreground font-body mb-2">
                      Province *
                    </label>
                    <Select value={formData.province} onValueChange={(v) => handleInputChange("province", v)}>
                      <SelectTrigger className={errors.province ? "border-destructive" : ""}>
                        <SelectValue placeholder="Select province" />
                      </SelectTrigger>
                      <SelectContent>
                        {provinces.map((p) => <SelectItem key={p} value={p}>{p}</SelectItem>)}
                      </SelectContent>
                    </Select>
                    {errors.province && <p className="text-xs text-destructive mt-1">{errors.province}</p>}
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-foreground font-body mb-2">
                      City *
                    </label>
                    <Input
                      value={formData.city}
                      onChange={(e) => handleInputChange("city", e.target.value)}
                      placeholder="e.g., Stellenbosch"
                      className={errors.city ? "border-destructive" : ""}
                    />
                    {errors.city && <p className="text-xs text-destructive mt-1">{errors.city}</p>}
                  </div>
                </div>

                <div>
                  <label className="block text-sm font-medium text-foreground font-body mb-2">
                    Physical Address *
                  </label>
                  <Textarea
                    value={formData.address}
                    onChange={(e) => handleInputChange("address", e.target.value)}
                    placeholder="Enter full school address"
                    className={`min-h-20 ${errors.address ? "border-destructive" : ""}`}
                  />
                  {errors.address && <p className="text-xs text-destructive mt-1">{errors.address}</p>}
                </div>

                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="block text-sm font-medium text-foreground font-body mb-2">
                      School Phone *
                    </label>
                    <Input
                      type="tel"
                      value={formData.schoolPhone}
                      onChange={(e) => handleInputChange("schoolPhone", e.target.value)}
                      placeholder="+27 21 555 0100"
                      className={errors.schoolPhone ? "border-destructive" : ""}
                    />
                    {errors.schoolPhone && <p className="text-xs text-destructive mt-1">{errors.schoolPhone}</p>}
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-foreground font-body mb-2">
                      School Email
                    </label>
                    <Input
                      type="email"
                      value={formData.schoolEmail}
                      onChange={(e) => handleInputChange("schoolEmail", e.target.value)}
                      placeholder="info@school.com"
                      className={errors.schoolEmail ? "border-destructive" : ""}
                    />
                    {errors.schoolEmail && <p className="text-xs text-destructive mt-1">{errors.schoolEmail}</p>}
                  </div>
                </div>

                <div>
                  <label className="block text-sm font-medium text-foreground font-body mb-2">
                    Principal Name *
                  </label>
                  <Input
                    value={formData.principalName}
                    onChange={(e) => handleInputChange("principalName", e.target.value)}
                    placeholder="Dr. Sarah van der Merwe"
                    className={errors.principalName ? "border-destructive" : ""}
                  />
                  {errors.principalName && <p className="text-xs text-destructive mt-1">{errors.principalName}</p>}
                </div>

                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="block text-sm font-medium text-foreground font-body mb-2">
                      Expected Students *
                    </label>
                    <Select value={formData.studentCount} onValueChange={(v) => handleInputChange("studentCount", v)}>
                      <SelectTrigger className={errors.studentCount ? "border-destructive" : ""}>
                        <SelectValue placeholder="Select range" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="1-100">1-100 students</SelectItem>
                        <SelectItem value="101-300">101-300 students</SelectItem>
                        <SelectItem value="301-500">301-500 students</SelectItem>
                        <SelectItem value="501-1000">501-1000 students</SelectItem>
                        <SelectItem value="1000+">1000+ students</SelectItem>
                      </SelectContent>
                    </Select>
                    {errors.studentCount && <p className="text-xs text-destructive mt-1">{errors.studentCount}</p>}
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-foreground font-body mb-2">
                      Year Founded
                    </label>
                    <Input
                      type="number"
                      value={formData.yearFounded}
                      onChange={(e) => handleInputChange("yearFounded", e.target.value)}
                      placeholder="1995"
                      min="1600"
                      max={new Date().getFullYear()}
                      className={errors.yearFounded ? "border-destructive" : ""}
                    />
                    {errors.yearFounded && <p className="text-xs text-destructive mt-1">{errors.yearFounded}</p>}
                  </div>
                </div>

                <div>
                  <label className="block text-sm font-medium text-foreground font-body mb-2">
                    School Website
                  </label>
                  <Input
                    type="url"
                    value={formData.website}
                    onChange={(e) => handleInputChange("website", e.target.value)}
                    placeholder="https://school.com"
                    className={errors.website ? "border-destructive" : ""}
                  />
                  {errors.website && <p className="text-xs text-destructive mt-1">{errors.website}</p>}
                </div>
              </form>

              <div className="flex gap-3 mt-8">
                <Button variant="outline" className="flex-1" onClick={handleBack}>
                  <ArrowLeft className="w-4 h-4 mr-2" />
                  Back
                </Button>
                <Button className="flex-1 bg-primary" onClick={handleNext}>
                  Continue
                  <ArrowRight className="w-4 h-4 ml-2" />
                </Button>
              </div>
            </>
          )}

          {/* Organization Information (Group) */}
          {step === "group-schools" && registrationType === "group" && (
            <>
              <h1 className="font-display text-3xl font-bold text-foreground mb-2">Organization Details</h1>
              <p className="text-muted-foreground font-body mb-8">
                Information about your multi-campus organization
              </p>

              <form className="space-y-5 max-h-96 overflow-y-auto pr-2">
                <div>
                  <label className="block text-sm font-medium text-foreground font-body mb-2">Primary Campus Type *</label>
                  <Select value={formData.schoolType} onValueChange={(value) => handleInputChange("schoolType", value)}>
                    <SelectTrigger className={errors.schoolType ? "border-destructive" : ""}><SelectValue placeholder="Select campus type" /></SelectTrigger>
                    <SelectContent>{schoolTypes.map(type => <SelectItem key={type} value={type}>{schoolTypeLabels[type]}</SelectItem>)}</SelectContent>
                  </Select>
                  {errors.schoolType && <p className="text-xs text-destructive mt-1">{errors.schoolType}</p>}
                </div>
                <div>
                  <label className="block text-sm font-medium text-foreground font-body mb-2">
                    Organization Name *
                  </label>
                  <div className="relative">
                    <Globe className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-muted-foreground" />
                    <Input
                      value={formData.organizationName}
                      onChange={(e) => handleInputChange("organizationName", e.target.value)}
                      placeholder="e.g., ABC Education Trust"
                      className={`pl-10 ${errors.organizationName ? "border-destructive" : ""}`}
                    />
                  </div>
                  {errors.organizationName && <p className="text-xs text-destructive mt-1">{errors.organizationName}</p>}
                </div>

                <div>
                  <label className="block text-sm font-medium text-foreground font-body mb-2">
                    Number of Schools Expected *
                  </label>
                  <div className="relative">
                    <Users className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-muted-foreground" />
                    <Input
                      type="number"
                      value={formData.numberOfSchools}
                      onChange={(e) => handleInputChange("numberOfSchools", e.target.value)}
                      placeholder="e.g., 5"
                      min="2"
                      className={`pl-10 ${errors.numberOfSchools ? "border-destructive" : ""}`}
                    />
                  </div>
                  {errors.numberOfSchools && <p className="text-xs text-destructive mt-1">{errors.numberOfSchools}</p>}
                  <p className="text-xs text-muted-foreground mt-1">Legacy plan: R799/month per school</p>
                </div>

                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="block text-sm font-medium text-foreground font-body mb-2">
                      Province *
                    </label>
                    <Select value={formData.groupProvince} onValueChange={(v) => handleInputChange("groupProvince", v)}>
                      <SelectTrigger className={errors.groupProvince ? "border-destructive" : ""}>
                        <SelectValue placeholder="Select province" />
                      </SelectTrigger>
                      <SelectContent>
                        {provinces.map((p) => <SelectItem key={p} value={p}>{p}</SelectItem>)}
                      </SelectContent>
                    </Select>
                    {errors.groupProvince && <p className="text-xs text-destructive mt-1">{errors.groupProvince}</p>}
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-foreground font-body mb-2">
                      City *
                    </label>
                    <Input
                      value={formData.groupCity}
                      onChange={(e) => handleInputChange("groupCity", e.target.value)}
                      placeholder="e.g., Johannesburg"
                      className={errors.groupCity ? "border-destructive" : ""}
                    />
                    {errors.groupCity && <p className="text-xs text-destructive mt-1">{errors.groupCity}</p>}
                  </div>
                </div>

                <div>
                  <label className="block text-sm font-medium text-foreground font-body mb-2">
                    Organization Address *
                  </label>
                  <Textarea
                    value={formData.groupAddress}
                    onChange={(e) => handleInputChange("groupAddress", e.target.value)}
                    placeholder="Headquarters address"
                    className={`min-h-20 ${errors.groupAddress ? "border-destructive" : ""}`}
                  />
                  {errors.groupAddress && <p className="text-xs text-destructive mt-1">{errors.groupAddress}</p>}
                </div>

                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="block text-sm font-medium text-foreground font-body mb-2">
                      Organization Phone *
                    </label>
                    <Input
                      type="tel"
                      value={formData.groupPhone}
                      onChange={(e) => handleInputChange("groupPhone", e.target.value)}
                      placeholder="+27 11 555 0200"
                      className={errors.groupPhone ? "border-destructive" : ""}
                    />
                    {errors.groupPhone && <p className="text-xs text-destructive mt-1">{errors.groupPhone}</p>}
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-foreground font-body mb-2">
                      Organization Email *
                    </label>
                    <Input
                      type="email"
                      value={formData.groupEmail}
                      onChange={(e) => handleInputChange("groupEmail", e.target.value)}
                      placeholder="info@organization.com"
                      className={errors.groupEmail ? "border-destructive" : ""}
                    />
                    {errors.groupEmail && <p className="text-xs text-destructive mt-1">{errors.groupEmail}</p>}
                  </div>
                </div>

                <div>
                  <label className="block text-sm font-medium text-foreground font-body mb-2">
                    Primary Campus Principal *
                  </label>
                  <Input
                    value={formData.principalName}
                    onChange={(e) => handleInputChange("principalName", e.target.value)}
                    placeholder="Principal or head of primary campus"
                    className={errors.principalName ? "border-destructive" : ""}
                  />
                  {errors.principalName && <p className="text-xs text-destructive mt-1">{errors.principalName}</p>}
                </div>

                <div>
                  <label className="block text-sm font-medium text-foreground font-body mb-2">
                    Expected Students at Primary Campus *
                  </label>
                  <Select value={formData.studentCount} onValueChange={(v) => handleInputChange("studentCount", v)}>
                    <SelectTrigger className={errors.studentCount ? "border-destructive" : ""}>
                      <SelectValue placeholder="Select primary campus range" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="1-100">1-100 students</SelectItem>
                      <SelectItem value="101-300">101-300 students</SelectItem>
                      <SelectItem value="301-500">301-500 students</SelectItem>
                      <SelectItem value="501-1000">501-1000 students</SelectItem>
                      <SelectItem value="1000+">1000+ students</SelectItem>
                    </SelectContent>
                  </Select>
                  {errors.studentCount && <p className="text-xs text-destructive mt-1">{errors.studentCount}</p>}
                </div>
              </form>

              <div className="flex gap-3 mt-8">
                <Button variant="outline" className="flex-1" onClick={handleBack}>
                  <ArrowLeft className="w-4 h-4 mr-2" />
                  Back
                </Button>
                <Button className="flex-1 bg-primary" onClick={handleNext}>
                  Continue
                  <ArrowRight className="w-4 h-4 ml-2" />
                </Button>
              </div>
            </>
          )}

          {/* Review & Subscribe */}
          {step === "review" && (
            <>
              <h1 className="font-display text-3xl font-bold text-foreground mb-2">Review & Subscribe</h1>
              <p className="text-muted-foreground font-body mb-8">
                Verify your information before creating your account
              </p>

              <div className="space-y-4 max-h-96 overflow-y-auto pr-2 mb-8">
                <div className="p-4 rounded-lg bg-muted/50 border border-border space-y-3">
                  <div>
                    <p className="text-xs text-muted-foreground font-body">Account Owner</p>
                    <p className="font-medium text-foreground">{formData.firstName} {formData.lastName}</p>
                    <p className="text-sm text-muted-foreground">{formData.email}</p>
                  </div>
                  <div className="border-t pt-3">
                    <p className="text-xs text-muted-foreground font-body">Phone</p>
                    <p className="font-medium text-foreground">{formData.phone}</p>
                  </div>
                  
                  {registrationType === "individual" && (
                    <>
                      <div className="border-t pt-3">
                        <p className="text-xs text-muted-foreground font-body">School</p>
                        <p className="font-medium text-foreground">{formData.schoolName}</p>
                        <p className="text-sm text-muted-foreground">{formData.schoolType ? schoolTypeLabels[formData.schoolType] : "School type not selected"} · {formData.city}, {formData.province}</p>
                        {formData.schoolRegistration.trim() && <p className="text-sm text-muted-foreground">Registration: {formData.schoolRegistration.trim()}</p>}
                      </div>
                      <div className="border-t pt-3">
                        <p className="text-xs text-muted-foreground font-body">Subscription Plan</p>
                        <p className="font-medium text-foreground capitalize">{formData.subscriptionTier}</p>
                        <p className="text-sm text-muted-foreground">
                          {formData.subscriptionTier === "essential" && "R499/month"}
                          {formData.subscriptionTier === "prestige" && "R999/month"}
                        </p>
                      </div>
                    </>
                  )}

                  {registrationType === "group" && (
                    <>
                      <div className="border-t pt-3">
                        <p className="text-xs text-muted-foreground font-body">Organization</p>
                        <p className="font-medium text-foreground">{formData.organizationName}</p>
                        <p className="text-sm text-muted-foreground">{formData.schoolType ? schoolTypeLabels[formData.schoolType] : "Campus type not selected"} · {formData.numberOfSchools} schools expected</p>
                      </div>
                      <div className="border-t pt-3">
                        <p className="text-xs text-muted-foreground font-body">Subscription Plan</p>
                        <p className="font-medium text-foreground">Legacy (Multi-Campus)</p>
                        <p className="text-sm text-muted-foreground">
                          R799/month × {formData.numberOfSchools} schools = R{parseInt(formData.numberOfSchools) * 799}/month
                        </p>
                      </div>
                    </>
                  )}
                </div>

                <div className="p-4 rounded-lg bg-success/10 border border-success/30 flex gap-3">
                  <CheckCircle2 className="w-5 h-5 text-success flex-shrink-0 mt-0.5" />
                  <div>
                    <p className="font-medium text-foreground text-sm">30-Day Free Trial</p>
                    <p className="text-xs text-muted-foreground">No credit card required. Delivery providers and optional modules still depend on school configuration.</p>
                  </div>
                </div>
              </div>

              <div className="flex gap-3 mb-4">
                <Button variant="outline" className="flex-1" onClick={handleBack}>
                  <ArrowLeft className="w-4 h-4 mr-2" />
                  Back
                </Button>
                <Button className="flex-1 bg-primary" onClick={handleNext} disabled={isLoading}>
                  {isLoading ? "Creating Account..." : "Create Account"}
                  {!isLoading && <ArrowRight className="w-4 h-4 ml-2" />}
                </Button>
              </div>

              <p className="text-xs text-muted-foreground text-center">
                By signing up, you agree to our{" "}
                <Link to="/terms" className="text-primary hover:underline">
                  Terms of Service
                </Link>
                {" and "}
                <Link to="/privacy" className="text-primary hover:underline">
                  Privacy Policy
                </Link>
              </p>
            </>
          )}

          {/* Success */}
          {step === "success" && (
            <div className="text-center">
              <motion.div
                initial={{ scale: 0 }}
                animate={{ scale: 1 }}
                transition={{ type: "spring", delay: 0.2 }}
                className="w-20 h-20 rounded-full bg-success/20 mx-auto flex items-center justify-center mb-6"
              >
                <CheckCircle2 className="w-10 h-10 text-success" />
              </motion.div>

              <h1 className="font-display text-3xl font-bold text-foreground mb-4">
                Check your email
              </h1>
              <p className="text-muted-foreground font-body mb-8">
                We sent a verification link to <strong>{formData.email}</strong>. You must verify the address before you can sign in.
              </p>

              <div className="p-4 rounded-lg bg-muted/50 border border-border mb-8">
                <p className="text-sm font-medium text-foreground mb-2">Next Steps:</p>
                <ul className="text-sm text-muted-foreground space-y-1 text-left">
                  <li>1. Open the verification email from Academixy</li>
                  <li>2. Click “Verify email address”</li>
                  <li>3. Return here and sign in as the school administrator</li>
                </ul>
              </div>

              <Link to="/login">
                <Button variant="default" size="lg" className="w-full">
                  Go to Login
                  <ArrowRight className="w-4 h-4 ml-2" />
                </Button>
              </Link>
            </div>
          )}
        </motion.div>
      </div>
    </div>
  );
};

export default Register;
