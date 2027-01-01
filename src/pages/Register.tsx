import { useCallback, useEffect, useLayoutEffect, useState } from "react";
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
import { defaultOwnerSetupAreaIds, normalizeOwnerSetupAreaIds, ownerSetupAreas, requiredOwnerSetupAreaIds, type OwnerSetupAreaId } from "@/lib/ownerSetupPlan";
import { AcademixyIcon } from "@/components/brand/AcademixyBrand";
import { SchoolLookup, provinceForEmis, type DbeSchool } from "@/components/registration/SchoolLookup";
import "./Register.css";

type RegistrationType = "individual" | "group" | null;
type Step = "type-select" | "account" | "school" | "group-schools" | "setup-plan" | "review" | "success";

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
  setupAreas: OwnerSetupAreaId[];
}

const provinces = [
  "Eastern Cape", "Free State", "Gauteng", "KwaZulu-Natal",
  "Limpopo", "Mpumalanga", "Northern Cape", "North West", "Western Cape"
];

function campusDraft(email:string) {
  try {
    const draft = JSON.parse(sessionStorage.getItem('campus-start') || 'null')
    if (draft?.expires > Date.now() && draft.schoolEmail.toLowerCase() === email.toLowerCase())
      return { schoolEmail: email, schoolName: String(draft.schoolName).slice(0,150) }
    sessionStorage.removeItem('campus-start')
  } catch { /* Optional form prefill */ }
  return {}
}
const emptyForm: FormData = {
  email: "", password: "", confirmPassword: "", firstName: "", lastName: "", phone: "",
  schoolName: "", schoolType: "", schoolRegistration: "", province: "", city: "", address: "",
  schoolPhone: "", schoolEmail: "", principalName: "", studentCount: "", yearFounded: "", website: "",
  organizationName: "", numberOfSchools: "1", groupEmail: "", groupPhone: "", groupAddress: "",
  groupCity: "", groupProvince: "", subscriptionTier: "prestige", billingEmail: "",
  setupAreas: [...defaultOwnerSetupAreaIds],
};
const emptyDbeDetails = { district: "", sector: "", phase: "", postal_code: "" };
const draftKey = "academixy_school_signup_v1";
const draftLifetime = 30 * 60 * 1000;

type SignupProfile = { email: string; first_name: string; last_name: string };
type RegistrationDraft = {
  ownerEmail: string;
  savedAt: number;
  step: Exclude<Step, "success">;
  registrationType: RegistrationType;
  fields: Omit<FormData, "email" | "password" | "confirmPassword">;
  dbeSchool?: DbeSchool;
  manualSchool: boolean;
  emisNumber: string;
  dbeDetails: typeof emptyDbeDetails;
  reattachDocuments: boolean;
};

function clearRegistrationDraft() {
  try { sessionStorage.removeItem(draftKey); } catch { /* The browser may deny storage. */ }
}

function readRegistrationDraft(email: string): RegistrationDraft | undefined {
  try {
    const stored = sessionStorage.getItem(draftKey);
    if (!stored) return;
    const draft = JSON.parse(stored) as RegistrationDraft;
    const age = Date.now() - draft?.savedAt;
    if (draft?.ownerEmail !== email || !Number.isFinite(age) || age < 0 || age >= draftLifetime
      || !["type-select", "account", "school", "group-schools", "setup-plan", "review"].includes(draft.step)
      || ![null, "individual", "group"].includes(draft.registrationType)
      || (draft.step !== "type-select" && !draft.registrationType)
      || (draft.step === "school" && draft.registrationType !== "individual")
      || (draft.step === "group-schools" && draft.registrationType !== "group")
      || !draft.fields || !draft.dbeDetails || typeof draft.emisNumber !== "string") {
      clearRegistrationDraft();
      return;
    }
    draft.fields.setupAreas = normalizeOwnerSetupAreaIds(draft.fields.setupAreas);
    return draft;
  } catch {
    clearRegistrationDraft();
  }
}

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
  const [signupState, setSignupState] = useState<"loading" | "ready" | "expired" | "unavailable">("loading");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [dbeSchool, setDbeSchool] = useState<DbeSchool>();
  const [manualSchool, setManualSchool] = useState(false);
  const [emisNumber, setEmisNumber] = useState("");
  const [dbeDetails, setDbeDetails] = useState(emptyDbeDetails);
  const [emisProof, setEmisProof] = useState<File>();
  const [supporting, setSupporting] = useState<File>();
  const [reattachDocuments, setReattachDocuments] = useState(false);
  const [pendingReview, setPendingReview] = useState(false);
  const officialLocked = !!dbeSchool || !manualSchool;
  const selectSchool = useCallback((school: DbeSchool) => {
    setDbeSchool(school);
    setEmisNumber(school.nat_emis);
    setDbeDetails({district:school.district??"",sector:school.sector??"",phase:school.phase??"",postal_code:school.postal_code??""});
    setFormData(current => ({...current, schoolName:school.official_name, province:school.province,
      city:school.town_city??"", address:school.street_address??"", schoolPhone:school.telephone??""}));
    setErrors({});
  }, []);
  function chooseManual(manual: boolean) {
    setManualSchool(manual);
    setDbeSchool(undefined);
    setEmisNumber("");
    setDbeDetails(emptyDbeDetails);
    setEmisProof(undefined);
    setSupporting(undefined);
    setReattachDocuments(false);
    setFormData(current => ({...current,schoolName:"",schoolRegistration:"",province:"",city:"",address:"",schoolPhone:""}));
    setErrors({});
  }
  
  const [formData, setFormData] = useState<FormData>(emptyForm);

  useEffect(() => {
    if (!centralMode) return;
    const controller = new AbortController();
    api.get<SignupProfile>("/auth/ieosuia/signup-profile", { signal: controller.signal })
      .then(({ data: profile }) => {
        if (controller.signal.aborted) return;
        const draft = readRegistrationDraft(profile.email);
        setFormData({
          ...emptyForm, ...campusDraft(profile.email), firstName: profile.first_name, lastName: profile.last_name,
          ...draft?.fields, email: profile.email, password: "", confirmPassword: "",
        });
        if (draft) {
          setRegistrationType(draft.registrationType);
          setDbeSchool(draft.dbeSchool);
          setManualSchool(draft.manualSchool);
          setEmisNumber(draft.emisNumber);
          setDbeDetails(draft.dbeDetails);
          setReattachDocuments(draft.reattachDocuments);
          setStep(["setup-plan", "review"].includes(draft.step) && draft.manualSchool && draft.registrationType === "individual"
            ? "school" : draft.step);
        }
        setSignupState("ready");
      })
      .catch(error => {
        if (controller.signal.aborted) return;
        const expired = error instanceof ApiError && error.status === 404;
        if (expired) clearRegistrationDraft();
        setSignupState(expired ? "expired" : "unavailable");
      });
    return () => controller.abort();
  }, [centralMode]);

  useLayoutEffect(() => {
    if (!centralMode || signupState !== "ready" || step === "success") return;
    const { email, password, confirmPassword, ...fields } = formData;
    const draft: RegistrationDraft = {
      ownerEmail: email, savedAt: Date.now(), step, registrationType, fields, dbeSchool,
      manualSchool, emisNumber, dbeDetails,
      reattachDocuments: manualSchool && (reattachDocuments || !!emisProof || !!supporting),
    };
    try { sessionStorage.setItem(draftKey, JSON.stringify(draft)); } catch { /* Allow signup without draft storage. */ }
  }, [centralMode, signupState, step, registrationType, formData, dbeSchool, manualSchool, emisNumber,
    dbeDetails, reattachDocuments, emisProof, supporting]);

  useEffect(() => {
    if (!centralMode) window.location.replace('/api/auth/ieosuia/start?screen_hint=signup');
  }, [centralMode]);

  useLayoutEffect(() => {
    if (centralMode) window.scrollTo({ top: 0, behavior: "instant" });
  }, [centralMode, step]);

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
      if (!manualSchool && !dbeSchool) newErrors.emisNumber = "Select a DBE school or choose School not listed.";
      if (manualSchool) {
        const province = provinceForEmis(emisNumber);
        if (!province) newErrors.emisNumber = "Enter a valid 9-digit National EMIS number.";
        else if (formData.province && province !== formData.province) newErrors.emisNumber = "The EMIS prefix and province do not match.";
        if (!emisProof) newErrors.emisNumber = newErrors.emisNumber || "Attach the school’s EMIS proof as a PDF.";
        else if ([emisProof, supporting].some(file => file && (!/\.pdf$/i.test(file.name) || file.size < 1 || file.size > 2 * 1024 * 1024))) {
          newErrors.emisNumber = "Each document must be a PDF no larger than 2 MB.";
        }
      }
      if (!formData.schoolName.trim()) newErrors.schoolName = "School name is required";
      else if (validateRegistrationField("schoolName", formData.schoolName)) newErrors.schoolName = validateRegistrationField("schoolName", formData.schoolName)!;
      if (!formData.schoolType) newErrors.schoolType = "School type is required";
      if (!formData.province) newErrors.province = "Province is required";
      const postalCode = dbeDetails.postal_code.trim();
      if (postalCode && postalCode !== dbeSchool?.postal_code?.trim() && !/^[0-9]{4}$/.test(postalCode)) {
        newErrors.postalCode = "Enter a 4-digit postal code.";
      }
      if (!dbeSchool && !formData.city.trim()) newErrors.city = "City is required";
      else if (!dbeSchool && validateRegistrationField("city", formData.city)) newErrors.city = validateRegistrationField("city", formData.city)!;
      if (!dbeSchool && !formData.address.trim()) newErrors.address = "Address is required";
      else if (!dbeSchool && validateRegistrationField("address", formData.address)) newErrors.address = validateRegistrationField("address", formData.address)!;
      if (!dbeSchool && !formData.schoolPhone.trim()) newErrors.schoolPhone = "School phone is required";
      else if (!dbeSchool && validateRegistrationField("schoolPhone", formData.schoolPhone)) newErrors.schoolPhone = validateRegistrationField("schoolPhone", formData.schoolPhone)!;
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

    if (step === "setup-plan" && requiredOwnerSetupAreaIds.some(id => !formData.setupAreas.includes(id))) {
      newErrors.setupAreas = "The school profile, people, permissions and approval rules are required.";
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
      setStep("setup-plan");
    } else if (step === "group-schools") {
      setStep("setup-plan");
    } else if (step === "setup-plan") {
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
    } else if (step === "setup-plan") {
      setStep(registrationType === "individual" ? "school" : "group-schools");
    } else if (step === "review") {
      setStep("setup-plan");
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
        setup_areas: formData.setupAreas,
        ...(registrationType === "individual" && {
          emis_number: emisNumber, is_manual_override: manualSchool, ...dbeDetails,
          postal_code: dbeDetails.postal_code.trim(),
        }),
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

      let body: typeof payload | globalThis.FormData = payload;
      if (registrationType === "individual" && manualSchool && emisProof) {
        body = new globalThis.FormData();
        body.append("registration", JSON.stringify(payload));
        body.append("emis_proof", emisProof);
        if (supporting) body.append("supporting", supporting);
      }
      const endpoint = registrationType === "individual" ? "/institutions/register" : "/auth/register";
      const response = await api.post<{dbe_validation_status?: string}>(endpoint, body);

      if (response.success) {
        clearRegistrationDraft();
        setPendingReview(response.data.dbe_validation_status === "pending_review");
        setStep("success");
      }
    } catch (error) {
      if(error instanceof ApiError&&error.data&&typeof error.data==='object'&&'fields'in error.data){
        const names:Record<string,keyof FormData>={first_name:'firstName',last_name:'lastName',school_name:'schoolName',school_type:'schoolType',school_registration:'schoolRegistration',school_phone:'schoolPhone',school_email:'schoolEmail',principal_name:'principalName',student_count:'studentCount',year_founded:'yearFounded',organization_name:'organizationName',number_of_schools:'numberOfSchools',group_email:'groupEmail',group_phone:'groupPhone',group_address:'groupAddress',group_city:'groupCity',group_province:'groupProvince',billing_email:'billingEmail',setup_areas:'setupAreas'};
        const fields=(error.data as {fields:Record<string,string>}).fields,next:Record<string,string>={};for(const[key,value]of Object.entries(fields))next[key === "emis_number" ? "emisNumber" : names[key]??key]=value;setErrors(next);
        const accountFields=['email','password','firstName','lastName','phone'];setStep(Object.keys(next).some(key=>accountFields.includes(key))?'account':next.setupAreas?'setup-plan':registrationType==='group'?'group-schools':'school');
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

  const progressSteps: { step: Step; label: string }[] = [
    { step: "type-select", label: "Choose Type" },
    { step: "account", label: "Your Account" },
    { step: registrationType === "group" ? "group-schools" : "school", label: registrationType === "group" ? "Organization" : "School Info" },
    { step: "setup-plan", label: "Setup Plan" },
    { step: "review", label: "Review" },
  ];
  const progressIndex = progressSteps.findIndex(item => item.step === step);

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
    <div className="register-page bg-gradient-to-b from-stone-50 via-white to-stone-50/80">
      {/* Left Side - Brand & Progress */}
      <aside className="register-brand">
        <div className="w-full max-w-md text-center">
          <Link to="/" className="mb-8 flex items-center justify-center gap-3">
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
            {progressSteps.map((item, idx) => (
              <div key={item.step} className="flex items-center gap-3">
                <div
                  className={`w-8 h-8 rounded-full flex items-center justify-center text-xs font-bold transition-all ${
                    step === item.step
                      ? "bg-accent text-foreground"
                      : idx < progressIndex
                      ? "bg-success text-success-foreground"
                      : "bg-primary/30 text-primary-foreground/60"
                  }`}
                >
                  {idx < progressIndex ? (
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
      </aside>

      {/* Right Side - Form */}
      <main className="register-form">
        <motion.div
          key={step}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ duration: 0.5 }}
          className="w-full max-w-md"
        >
          {signupState !== "ready" ? (
            <div className="space-y-4">
              <h1 className="font-display text-3xl font-bold">
                {signupState === "loading" ? "Loading your registration" : "Resume your registration"}
              </h1>
              {signupState === "loading" ? <p role="status">Checking your IEOSUIA signup session…</p>
                : signupState === "expired" ? <>
                  <p>Your signup session expired. Continue with IEOSUIA to start again.</p>
                  <Button asChild><a href="/api/auth/ieosuia/start?screen_hint=signup">Continue with IEOSUIA</a></Button>
                </> : <>
                  <p>We couldn’t check your signup session. Refresh this page to try again.</p>
                  <Button onClick={() => window.location.reload()}>Refresh page</Button>
                </>}
            </div>
          ) : <>
          {/* Mobile Logo */}
          <Link to="/" className="flex lg:hidden items-center gap-2 mb-6">
            <div className="w-10 h-10 rounded-lg bg-secondary flex items-center justify-center p-1">
              <AcademixyIcon className="w-full h-full" decorative />
            </div>
            <span className="font-display text-xl font-bold text-foreground">Academixy</span>
          </Link>

          {step !== "success" && <div className="mb-6 rounded-xl border border-emerald-300 bg-emerald-50 p-4 text-sm text-emerald-900">Your verified IEOSUIA identity is connected. Complete only the school details below; Academixy will not ask for another password.</div>}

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

              <form className="space-y-5" onSubmit={event => event.preventDefault()}>
                <section className="space-y-3 rounded-xl border bg-card p-4" aria-labelledby="dbe-school-heading">
                  <h2 id="dbe-school-heading" className="font-semibold">Find your school in the DBE masterlist</h2>
                  {!manualSchool && !dbeSchool && <SchoolLookup onSelect={selectSchool} />}
                  {dbeSchool && <div className="flex flex-wrap items-center justify-between gap-3">
                    <p className="text-sm"><strong>{dbeSchool.official_name}</strong> · Matched to the DBE masterlist</p>
                    <Button type="button" variant="outline" onClick={() => chooseManual(false)}>Change school</Button>
                  </div>}
                  {!dbeSchool && <Button type="button" variant="outline" onClick={() => chooseManual(!manualSchool)}>
                    {manualSchool ? "Back to school search" : "School not listed?"}
                  </Button>}
                  {(manualSchool || dbeSchool) && <label className="block space-y-1 text-sm font-medium">
                    National EMIS number<Input inputMode="numeric" maxLength={9} value={emisNumber} readOnly={!!dbeSchool}
                      onChange={event => setEmisNumber(event.target.value.replace(/[^0-9]/g, ""))} />
                  </label>}
                  {errors.emisNumber && <p role="alert" className="text-sm text-destructive">{errors.emisNumber}</p>}
                  {manualSchool && <div className="space-y-3">
                    <p className="text-sm text-muted-foreground">Upload the school’s EMIS allocation certificate or provincial registration letter. Academixy will record these details as pending review.</p>
                    {reattachDocuments && <p role="status" className="text-sm">Reattach your PDFs after refreshing to continue.</p>}
                    <label className="block space-y-1 text-sm font-medium">EMIS proof PDF (required)
                      <Input type="file" accept=".pdf,application/pdf" onChange={event => setEmisProof(event.target.files?.[0])} />
                    </label>
                    {emisProof && <p className="text-xs text-muted-foreground">{emisProof.name}</p>}
                    <label className="block space-y-1 text-sm font-medium">Additional supporting PDF (optional)
                      <Input type="file" accept=".pdf,application/pdf" onChange={event => setSupporting(event.target.files?.[0])} />
                    </label>
                    {supporting && <p className="text-xs text-muted-foreground">{supporting.name}</p>}
                    <p className="text-xs text-muted-foreground">Maximum 2 MB per PDF.</p>
                  </div>}
                </section>
                {(manualSchool || dbeSchool) && <div className="grid gap-3 sm:grid-cols-2">
                  {([["district","District",160],["sector","Sector",80],["phase","Phase",100]] as const).map(([name,label,maxLength]) =>
                    <label key={name} className="space-y-1 text-sm font-medium">{label}
                      <Input value={dbeDetails[name]} readOnly={!!dbeSchool} maxLength={maxLength}
                        onChange={event => setDbeDetails(current => ({...current,[name]:event.target.value}))} />
                    </label>)}
                  <div className="space-y-1">
                    <label htmlFor="registration-postal-code" className="text-sm font-medium">Postal code</label>
                    <Input id="registration-postal-code" name="postal_code" inputMode="numeric" autoComplete="postal-code"
                      value={dbeDetails.postal_code} maxLength={10} aria-invalid={!!errors.postalCode}
                      aria-describedby={errors.postalCode ? "registration-postal-error" : undefined}
                      onChange={event => {
                        const postalCode = event.target.value;
                        setDbeDetails(current => ({ ...current, postal_code: postalCode }));
                        if (errors.postalCode) setErrors(current => ({ ...current, postalCode: "" }));
                      }} />
                    {errors.postalCode && <p id="registration-postal-error" role="alert" className="text-destructive">{errors.postalCode}</p>}
                  </div>
                </div>}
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
                      disabled={officialLocked && !dbeSchool} readOnly={!!dbeSchool}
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
                    <Select disabled={officialLocked} value={formData.province} onValueChange={(v) => handleInputChange("province", v)}>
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
                      disabled={officialLocked && !dbeSchool} readOnly={!!dbeSchool}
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
                      disabled={officialLocked && !dbeSchool} readOnly={!!dbeSchool}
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
                      disabled={officialLocked && !dbeSchool} readOnly={!!dbeSchool}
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

              <form className="space-y-5">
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

          {step === "setup-plan" && (
            <>
              <h1 className="font-display text-3xl font-bold text-foreground mb-2">Choose your setup plan</h1>
              <p className="text-muted-foreground font-body mb-2">
                Select what your school will use. These choices become the Owner’s checklist of what still needs to be configured before the system is fully ready.
              </p>
              <p className="text-xs text-muted-foreground mb-6">
                This plans the setup work; it does not grant hidden platform or developer access. You will review and assign staff permissions securely after enrolment.
              </p>

              <fieldset className="space-y-3">
                <legend className="sr-only">Owner setup areas</legend>
                {ownerSetupAreas.map(area => {
                  const selected = formData.setupAreas.includes(area.id);
                  return <label key={area.id} className={`flex cursor-pointer gap-3 rounded-xl border p-4 transition-colors ${selected ? "border-primary bg-primary/5" : "border-border hover:border-primary/50"}`}>
                    <input
                      type="checkbox"
                      className="mt-1 h-4 w-4 rounded border-border accent-primary"
                      checked={selected}
                      disabled={area.required}
                      onChange={event => {
                        const setupAreas = event.target.checked
                          ? [...formData.setupAreas, area.id]
                          : formData.setupAreas.filter(id => id !== area.id);
                        setFormData(current => ({ ...current, setupAreas }));
                        setErrors(current => ({ ...current, setupAreas: "" }));
                      }}
                    />
                    <span>
                      <span className="flex items-center gap-2 font-medium text-foreground">
                        {area.label}
                        {area.required && <span className="rounded-full bg-muted px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">Required</span>}
                      </span>
                      <span className="mt-1 block text-sm text-muted-foreground">{area.description}</span>
                    </span>
                  </label>;
                })}
              </fieldset>
              {errors.setupAreas && <p className="mt-2 text-xs text-destructive">{errors.setupAreas}</p>}

              <div className="flex gap-3 mt-8">
                <Button variant="outline" className="flex-1" onClick={handleBack}><ArrowLeft className="w-4 h-4 mr-2" />Back</Button>
                <Button className="flex-1 bg-primary" onClick={handleNext}>Continue<ArrowRight className="w-4 h-4 ml-2" /></Button>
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

              <div className="mb-8 space-y-4">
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
                        <p className="text-sm text-muted-foreground">National EMIS {emisNumber} · {manualSchool ? "Documents pending review" : "Matched to the DBE masterlist"}</p>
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
                  <div className="border-t pt-3">
                    <p className="text-xs text-muted-foreground font-body">Owner setup checklist</p>
                    <p className="font-medium text-foreground">{formData.setupAreas.length} areas selected</p>
                    <p className="text-sm text-muted-foreground">
                      {ownerSetupAreas.filter(area => formData.setupAreas.includes(area.id)).map(area => area.label).join(" · ")}
                    </p>
                  </div>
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
                {pendingReview ? "School registered · DBE documents pending review" : "Your school is ready"}
              </h1>
              <p className="text-muted-foreground font-body mb-8">
                Your verified IEOSUIA account is connected. Continue with IEOSUIA to open your school workspace.
              </p>

              <Button asChild variant="default" size="lg" className="w-full">
                <a href="/api/auth/ieosuia/start">
                  Continue with IEOSUIA
                  <ArrowRight className="w-4 h-4 ml-2" />
                </a>
              </Button>
            </div>
          )}
          </>}
        </motion.div>
      </main>
    </div>
  );
};

export default Register;
