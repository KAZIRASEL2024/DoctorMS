"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { apiClient } from "@/lib/api-client";
import { UserPlus, ArrowLeft, CheckCircle, AlertCircle, Eye, EyeOff, Wand2 } from "lucide-react";
import Link from "next/link";
import { BackButton } from "@/components/ui/back-button";

type FieldErrors = Record<string, string>;

const PHONE_REGEX = /^01\d{9}$/;
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const inputClass = (hasError?: boolean) =>
  `w-full p-2.5 border rounded-lg text-sm ${
    hasError ? "border-red-400 focus:border-red-500" : "border-slate-200"
  }`;

const FieldError = ({ message }: { message?: string }) =>
  message ? <p className="mt-1 text-xs text-red-600 font-medium">{message}</p> : null;

export default function RegisterPatientPage() {
  const router = useRouter();
  const queryClient = useQueryClient();

  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [dob, setDob] = useState("");
  const [gender, setGender] = useState("FEMALE");
  const [bloodGroup, setBloodGroup] = useState("O+");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [address, setAddress] = useState("");
  const [city, setCity] = useState("Dhaka");
  const [allergies, setAllergies] = useState("");
  const [chronicConditions, setChronicConditions] = useState("");
  const [emergencyName, setEmergencyName] = useState("");
  const [emergencyPhone, setEmergencyPhone] = useState("");
  const [notes, setNotes] = useState("");

  // Portal login credentials
  const [temporaryPassword, setTemporaryPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);

  // Optional patient profile photo
  const [avatarFile, setAvatarFile] = useState<File | null>(null);
  const [avatarPreview, setAvatarPreview] = useState<string | null>(null);
  const [avatarUrl, setAvatarUrl] = useState<string | null>(null);
  const [uploadingAvatar, setUploadingAvatar] = useState(false);

  const [errors, setErrors] = useState<FieldErrors>({});
  const [bannerError, setBannerError] = useState<string | null>(null);
  const [successResult, setSuccessResult] = useState<any | null>(null);

  const registerMutation = useMutation({
    mutationFn: (data: any) =>
      apiClient("/patients", {
        method: "POST",
        body: JSON.stringify(data),
      }),
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: ["patients"] });
      setSuccessResult(data);
      setBannerError(null);
    },
    onError: (err: any) => {
      const status = err?.status;
      const msg = err?.message || "Unknown error";
      if (status === 409 || status === 422) {
        setBannerError(msg);
      } else {
        setBannerError(`Failed to register patient: ${msg}`);
      }
    },
  });

  const clearFieldError = (field: string) =>
    setErrors((prev) => {
      if (!prev[field]) return prev;
      const next = { ...prev };
      delete next[field];
      return next;
    });

  const validate = (): FieldErrors => {
    const e: FieldErrors = {};

    const fn = firstName.trim();
    if (!fn) e.firstName = "First name is required";
    else if (fn.length < 2) e.firstName = "First name must be at least 2 characters";
    else if (/^\d+$/.test(fn)) e.firstName = "First name cannot be purely numeric";

    const ln = lastName.trim();
    if (!ln) e.lastName = "Last name is required";
    else if (ln.length < 2) e.lastName = "Last name must be at least 2 characters";
    else if (/^\d+$/.test(ln)) e.lastName = "Last name cannot be purely numeric";

    if (!dob) e.dob = "Date of birth is required";
    else if (dob > new Date().toISOString().slice(0, 10))
      e.dob = "Date of birth cannot be in the future";

    const ph = phone.trim();
    if (!ph) e.phone = "Phone number is required";
    else if (!PHONE_REGEX.test(ph))
      e.phone =
        "Phone number must be exactly 11 digits and start with 01 (e.g., 01712345678)";

    const em = email.trim();
    if (em) {
      if (!EMAIL_REGEX.test(em)) e.email = "Enter a valid email address";
    } else if (temporaryPassword.trim()) {
      e.email = "Email is required when a temporary password is provided";
    }

    const tp = temporaryPassword.trim();
    if (tp && tp.length < 8)
      e.temporaryPassword = "Temporary password must be at least 8 characters";

    return e;
  };

  const generatePassword = () => {
    const chars =
      "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789!@#$%";
    let pw = "";
    const arr = new Uint32Array(12);
    if (typeof window !== "undefined" && window.crypto) {
      window.crypto.getRandomValues(arr);
      for (let i = 0; i < 12; i++) pw += chars[arr[i] % chars.length];
    } else {
      for (let i = 0; i < 12; i++)
        pw += chars[Math.floor(Math.random() * chars.length)];
    }
    setTemporaryPassword(pw);
    clearFieldError("temporaryPassword");
  };

  const handleAvatarChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0] || null;
    setBannerError(null);
    if (!file) {
      setAvatarFile(null);
      setAvatarPreview(null);
      return;
    }
    if (!["image/png", "image/jpeg", "image/webp"].includes(file.type)) {
      setBannerError("Unsupported photo format. Please use PNG, JPG, or WEBP.");
      setAvatarFile(null);
      setAvatarPreview(null);
      return;
    }
    setAvatarFile(file);
    setAvatarPreview(URL.createObjectURL(file));
  };

  const uploadAvatar = async (): Promise<string | null> => {
    if (!avatarFile) return avatarUrl;
    setUploadingAvatar(true);
    try {
      const formData = new FormData();
      formData.append("file", avatarFile);
      const res = await apiClient<any>("/patients/avatar", {
        method: "POST",
        body: formData,
      });
      const url = res?.avatar_url || null;
      setAvatarUrl(url);
      return url;
    } catch (err: any) {
      setBannerError(err?.message || "Failed to upload profile photo.");
      return null;
    } finally {
      setUploadingAvatar(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBannerError(null);
    const found = validate();
    setErrors(found);
    if (Object.keys(found).length > 0) return;

    const allergiesList = allergies
      ? allergies.split(",").map((s) => s.trim()).filter(Boolean)
      : [];
    const conditionsList = chronicConditions
      ? chronicConditions.split(",").map((s) => s.trim()).filter(Boolean)
      : [];

    const uploadedAvatarUrl = await uploadAvatar();
    if (avatarFile && !uploadedAvatarUrl) return;

    registerMutation.mutate({
      first_name: firstName.trim(),
      last_name: lastName.trim(),
      date_of_birth: dob,
      gender,
      blood_group: bloodGroup,
      phone: phone.trim(),
      email: email.trim() || null,
      temporary_password: temporaryPassword.trim() || null,
      address_line: address || undefined,
      city,
      emergency_contact_name: emergencyName || undefined,
      emergency_contact_phone: emergencyPhone || undefined,
      allergies: allergiesList,
      chronic_conditions: conditionsList,
      notes: notes || undefined,
      avatar_url: uploadedAvatarUrl || undefined,
    });
  };

  const resetForm = () => {
    setSuccessResult(null);
    setFirstName("");
    setLastName("");
    setDob("");
    setPhone("");
    setEmail("");
    setTemporaryPassword("");
    setAvatarFile(null);
    setAvatarPreview(null);
    setAvatarUrl(null);
    setErrors({});
    setBannerError(null);
  };

  return (
    <div className="max-w-3xl mx-auto space-y-6">
      <div className="flex items-center gap-3">
        <BackButton fallbackHref="/dashboard/patients" />
        <div>
          <h1 className="text-2xl font-bold text-slate-800">Walk-In & New Patient Registration</h1>
          <p className="text-xs text-slate-500 mt-1">
            Enrolls patient into clinic tenant database and provisions unique Medical Record Number (MRN).
          </p>
        </div>
      </div>

      {successResult ? (
        <div className="bg-white p-8 rounded-2xl border border-slate-200 shadow-sm text-center space-y-4">
          <div className="w-16 h-16 bg-emerald-100 text-emerald-600 rounded-full flex items-center justify-center mx-auto">
            <CheckCircle className="w-10 h-10" />
          </div>
          <h2 className="text-xl font-bold text-slate-900">Patient Registered Successfully!</h2>
          <p className="text-sm text-slate-600 max-w-md mx-auto">
            {successResult.first_name} {successResult.last_name} has been enrolled. Generated MRN:
          </p>
          <div className="inline-block p-3 bg-emerald-50 border border-emerald-200 rounded-xl font-mono text-xl font-bold text-emerald-800">
            {successResult.mrn}
          </div>
          {successResult.user_id && (
            <p className="text-xs text-emerald-700">
              Portal account provisioned. The patient can log in with their email and the temporary password.
            </p>
          )}
          <div className="pt-4 flex items-center justify-center gap-3">
            <Link
              href="/dashboard/appointments/book"
              className="px-5 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-sm font-semibold transition"
            >
              Book Appointment Now
            </Link>
            <button
              onClick={resetForm}
              className="px-5 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg text-sm font-semibold transition"
            >
              Register Another Walk-In
            </button>
          </div>
        </div>
      ) : (
        <form onSubmit={handleSubmit} noValidate className="bg-white p-4 sm:p-6 rounded-2xl border border-slate-200 shadow-sm space-y-5">
          {bannerError && (
            <div className="flex items-start gap-2 p-3 rounded-xl bg-red-50 border border-red-200 text-red-700 text-sm">
              <AlertCircle className="w-4 h-4 mt-0.5 flex-shrink-0" />
              <span>{bannerError}</span>
            </div>
          )}

          <h3 className="font-bold text-sm text-slate-800 border-b pb-2">Patient Profile Photo</h3>
          <div className="flex items-center gap-4">
            {avatarPreview || avatarUrl ? (
              <img
                src={avatarPreview || (avatarUrl ? avatarUrl : "")}
                alt="Patient photo preview"
                className="w-16 h-16 rounded-full object-cover border border-slate-200 shrink-0 bg-slate-100"
              />
            ) : (
              <div className="w-16 h-16 rounded-full bg-emerald-100 text-emerald-700 flex items-center justify-center font-bold text-lg border border-emerald-200 shrink-0">
                {(firstName?.[0] || "") + (lastName?.[0] || "") || "P"}
              </div>
            )}
            <div>
              <input
                type="file"
                accept="image/png,image/jpeg,image/webp"
                onChange={handleAvatarChange}
                className="text-xs text-slate-600 file:mr-3 file:py-1.5 file:px-3 file:rounded-lg file:border-0 file:text-xs file:font-semibold file:bg-emerald-50 file:text-emerald-700 hover:file:bg-emerald-100 cursor-pointer"
              />
              <p className="text-[11px] text-slate-400 mt-1">
                Optional. PNG, JPG, or WEBP. Stored as a URL (never Base64).
              </p>
              {uploadingAvatar && (
                <p className="text-[11px] text-emerald-600 mt-1">Uploading photo...</p>
              )}
            </div>
          </div>

          <h3 className="font-bold text-sm text-slate-800 border-b pb-2">1. Demographics</h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">First Name *</label>
              <input
                type="text"
                value={firstName}
                onChange={(e) => { setFirstName(e.target.value); clearFieldError("firstName"); }}
                placeholder="e.g. Tanzim"
                className={inputClass(!!errors.firstName)}
              />
              <FieldError message={errors.firstName} />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Last Name *</label>
              <input
                type="text"
                value={lastName}
                onChange={(e) => { setLastName(e.target.value); clearFieldError("lastName"); }}
                placeholder="e.g. Ahmed"
                className={inputClass(!!errors.lastName)}
              />
              <FieldError message={errors.lastName} />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Date of Birth *</label>
              <input
                type="date"
                value={dob}
                max={new Date().toISOString().slice(0, 10)}
                onChange={(e) => { setDob(e.target.value); clearFieldError("dob"); }}
                className={inputClass(!!errors.dob)}
              />
              <FieldError message={errors.dob} />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Gender *</label>
              <select
                value={gender}
                onChange={(e) => setGender(e.target.value)}
                className="w-full p-2.5 border rounded-lg text-sm bg-white border-slate-200"
              >
                <option value="MALE">Male</option>
                <option value="FEMALE">Female</option>
                <option value="OTHER">Other</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Blood Group</label>
              <select
                value={bloodGroup}
                onChange={(e) => setBloodGroup(e.target.value)}
                className="w-full p-2.5 border rounded-lg text-sm bg-white border-slate-200"
              >
                <option value="A+">A+</option>
                <option value="A-">A-</option>
                <option value="B+">B+</option>
                <option value="B-">B-</option>
                <option value="O+">O+</option>
                <option value="O-">O-</option>
                <option value="AB+">AB+</option>
                <option value="AB-">AB-</option>
              </select>
            </div>
          </div>

          <h3 className="font-bold text-sm text-slate-800 border-b pb-2 pt-2">2. Contact Details</h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Phone Number *</label>
              <input
                type="tel"
                value={phone}
                onChange={(e) => { setPhone(e.target.value); clearFieldError("phone"); }}
                placeholder="017XXXXXXXX"
                className={inputClass(!!errors.phone) + " font-mono"}
              />
              <FieldError message={errors.phone} />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Email Address{temporaryPassword.trim() ? " *" : ""}
              </label>
              <input
                type="email"
                value={email}
                onChange={(e) => { setEmail(e.target.value); clearFieldError("email"); }}
                placeholder="optional@domain.com"
                className={inputClass(!!errors.email)}
              />
              <FieldError message={errors.email} />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Street Address</label>
              <input
                type="text"
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                placeholder="House 12, Road 4, Dhanmondi"
                className="w-full p-2.5 border rounded-lg text-sm border-slate-200"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">City</label>
              <input
                type="text"
                value={city}
                onChange={(e) => setCity(e.target.value)}
                className="w-full p-2.5 border rounded-lg text-sm border-slate-200"
              />
            </div>
          </div>

          <h3 className="font-bold text-sm text-slate-800 border-b pb-2 pt-2">3. Portal Login Credentials</h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Temporary Password
              </label>
              <div className="relative">
                <input
                  type={showPassword ? "text" : "password"}
                  value={temporaryPassword}
                  onChange={(e) => { setTemporaryPassword(e.target.value); clearFieldError("temporaryPassword"); }}
                  placeholder="Min. 8 characters (optional)"
                  className={inputClass(!!errors.temporaryPassword) + " pr-10"}
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((s) => !s)}
                  className="absolute inset-y-0 right-0 px-3 flex items-center text-slate-400 hover:text-slate-600"
                  aria-label={showPassword ? "Hide password" : "Show password"}
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
              <FieldError message={errors.temporaryPassword} />
              <p className="mt-1 text-[11px] text-slate-400">
                Leave blank to auto-generate a secure password. Requires an email above.
              </p>
            </div>
            <div className="flex items-end">
              <button
                type="button"
                onClick={generatePassword}
                className="inline-flex items-center gap-1.5 px-3 py-2.5 text-xs font-semibold text-emerald-700 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 rounded-lg transition"
              >
                <Wand2 className="w-4 h-4" />
                Auto-Generate Password
              </button>
            </div>
          </div>

          <h3 className="font-bold text-sm text-slate-800 border-b pb-2 pt-2">4. Medical Baseline</h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Known Drug Allergies (Comma separated)
              </label>
              <input
                type="text"
                value={allergies}
                onChange={(e) => setAllergies(e.target.value)}
                placeholder="Penicillin, Sulfa drugs"
                className="w-full p-2.5 border rounded-lg text-sm border-slate-200"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Chronic Conditions
              </label>
              <input
                type="text"
                value={chronicConditions}
                onChange={(e) => setChronicConditions(e.target.value)}
                placeholder="Hypertension, Type 2 Diabetes"
                className="w-full p-2.5 border rounded-lg text-sm border-slate-200"
              />
            </div>
          </div>

          <div className="pt-4 border-t flex items-center justify-end gap-3">
            <Link
              href="/dashboard/receptionist"
              className="px-4 py-2 text-sm text-slate-600 hover:text-slate-800"
            >
              Cancel
            </Link>
            <button
              type="submit"
              disabled={registerMutation.isPending}
              className="px-6 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-sm font-semibold shadow-sm transition disabled:opacity-60"
            >
              {registerMutation.isPending ? "Registering..." : "Register Patient"}
            </button>
          </div>
        </form>
      )}
    </div>
  );
}