"use client";

import React, { useState, Suspense } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import { apiFetch } from "@/lib/api-client";
import {
  ShieldCheck,
  CreditCard,
  Smartphone,
  Building,
  CheckCircle2,
  AlertCircle,
  Loader2,
  ArrowLeft,
  Lock,
  Sparkles,
} from "lucide-react";

type PaymentCategory = "mobile" | "card" | "netbanking";

interface MobileChannel {
  id: string;
  name: string;
  color: string;
  badgeBg: string;
  logoText: string;
  subtitle: string;
}

const MOBILE_CHANNELS: MobileChannel[] = [
  {
    id: "bKash",
    name: "bKash",
    color: "border-pink-500 text-pink-600 bg-pink-50/50 hover:bg-pink-50",
    badgeBg: "bg-pink-600 text-white",
    logoText: "bKash",
    subtitle: "Personal / Agent Wallet",
  },
  {
    id: "Nagad",
    name: "Nagad",
    color: "border-orange-500 text-orange-600 bg-orange-50/50 hover:bg-orange-50",
    badgeBg: "bg-orange-600 text-white",
    logoText: "নগদ",
    subtitle: "Dak Bivag Digital Banking",
  },
  {
    id: "Rocket",
    name: "Rocket",
    color: "border-purple-500 text-purple-600 bg-purple-50/50 hover:bg-purple-50",
    badgeBg: "bg-purple-600 text-white",
    logoText: "Rocket",
    subtitle: "DBBL Mobile Banking",
  },
  {
    id: "Upay",
    name: "Upay",
    color: "border-blue-500 text-blue-600 bg-blue-50/50 hover:bg-blue-50",
    badgeBg: "bg-blue-600 text-white",
    logoText: "upay",
    subtitle: "UCB Digital Banking",
  },
];

function SSLCommerzSandboxContent() {
  const router = useRouter();
  const searchParams = useSearchParams();

  const tranId = searchParams.get("tran_id") || `SSLCZ-DEMO-${Date.now().toString().slice(-6)}`;
  const invoiceId = searchParams.get("invoice_id") || "";
  const invoiceNumber = searchParams.get("invoice_number") || "INV-SAMPLE";
  const amountStr = searchParams.get("amount") || "0.00";
  const patientName = searchParams.get("patient_name") || "Valued Patient";
  const amount = parseFloat(amountStr) || 0.0;

  const [activeCategory, setActiveCategory] = useState<PaymentCategory>("mobile");
  const [selectedMobileChannel, setSelectedMobileChannel] = useState<string>("bKash");

  // Mobile Banking Form State
  const [mobileNumber, setMobileNumber] = useState("01712345678");
  const [mobilePin, setMobilePin] = useState("1234");
  const [otpCode, setOtpCode] = useState("789123");
  const [isOtpStep, setIsOtpStep] = useState(false);

  // Card Form State
  const [cardNumber, setCardNumber] = useState("4111 2222 3333 4444");
  const [cardHolder, setCardHolder] = useState(patientName);
  const [cardExpiry, setCardExpiry] = useState("12/28");
  const [cardCvv, setCardCvv] = useState("321");

  const [isProcessing, setIsProcessing] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const handleCompletePayment = async (channelName: string) => {
    setIsProcessing(true);
    setErrorMsg(null);

    try {
      const payload = {
        invoice_id: invoiceId,
        invoice_number: invoiceNumber,
        tran_id: tranId,
        val_id: `VAL-${Date.now()}`,
        card_type: channelName,
        bank_tran_id: `BANK-${Math.floor(100000 + Math.random() * 900000)}`,
        amount: amount,
      };

      const res = await apiFetch("/payments/sslcommerz/success", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Accept: "application/json",
        },
        body: JSON.stringify(payload),
      });

      if (!res.ok) {
        const errData = await res.json().catch(() => ({ detail: "Payment confirmation failed" }));
        throw new Error(errData.detail || "Payment processing error");
      }

      const result = await res.json();
      setSuccessMsg(`Payment of ৳${amount.toFixed(2)} successful via ${channelName}!`);

      setTimeout(() => {
        if (result.redirect_url) {
          router.push(result.redirect_url);
        } else {
          router.push(`/patient/bills?payment=success&invoice_id=${invoiceId}&tran_id=${tranId}`);
        }
      }, 1000);
    } catch (err: any) {
      setErrorMsg(err.message || "Failed to finalize payment");
      setIsProcessing(false);
    }
  };

  const handleCancel = () => {
    router.push(`/patient/bills?payment=cancelled&tran_id=${tranId}`);
  };

  return (
    <div className="min-h-screen bg-slate-900/95 py-6 px-4 sm:px-6 flex flex-col items-center justify-center text-slate-800">
      {/* Top Banner Notice */}
      <div className="w-full max-w-2xl mb-4 bg-amber-500/15 border border-amber-500/30 rounded-xl p-3 flex items-center justify-between text-amber-200 text-xs sm:text-sm">
        <div className="flex items-center gap-2">
          <Sparkles className="w-4 h-4 text-amber-400 shrink-0" />
          <span>
            <strong>SSLCOMMERZ SANDBOX MODE</strong>: Test environment for bKash, Nagad, Rocket & Cards.
          </span>
        </div>
        <span className="hidden sm:inline bg-amber-400/20 px-2 py-0.5 rounded text-[11px] font-mono font-bold">
          LIVE DEMO READY
        </span>
      </div>

      {/* Main Payment Container */}
      <div className="w-full max-w-2xl bg-white rounded-2xl shadow-2xl border border-slate-200 overflow-hidden flex flex-col">
        {/* Header with Hospital & SSLCommerz Branding */}
        <div className="bg-gradient-to-r from-slate-900 via-slate-800 to-emerald-950 p-5 text-white flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-white/10 flex items-center justify-center border border-white/20">
              <ShieldCheck className="w-6 h-6 text-emerald-400" />
            </div>
            <div>
              <div className="text-xs uppercase tracking-wider font-semibold text-emerald-300">
                SSLCOMMERZ SECURE PAYMENT GATEWAY
              </div>
              <h1 className="text-lg font-bold text-white leading-tight">
                Metro Health Polyclinic & Diagnostics
              </h1>
              <div className="text-xs text-slate-300 font-mono">Invoice #{invoiceNumber}</div>
            </div>
          </div>

          <div className="sm:text-right bg-white/5 border border-white/10 rounded-xl p-3 sm:min-w-[160px]">
            <div className="text-[11px] text-slate-300 uppercase font-semibold">Total Payable</div>
            <div className="text-2xl font-black text-emerald-300">৳{amount.toFixed(2)}</div>
            <div className="text-[11px] text-slate-400">Currency: BDT</div>
          </div>
        </div>

        {/* Order Details Bar */}
        <div className="bg-slate-50 border-b border-slate-200 px-5 py-2.5 text-xs text-slate-600 flex flex-wrap items-center justify-between gap-2">
          <div>
            <span className="font-semibold text-slate-500">Patient:</span>{" "}
            <span className="font-bold text-slate-800">{patientName}</span>
          </div>
          <div>
            <span className="font-semibold text-slate-500">Tran ID:</span>{" "}
            <span className="font-mono text-slate-700">{tranId}</span>
          </div>
          <div className="flex items-center gap-1 text-emerald-700 font-semibold">
            <Lock className="w-3.5 h-3.5" /> 256-Bit SSL Encrypted
          </div>
        </div>

        {/* Payment Methods Nav Tabs */}
        <div className="grid grid-cols-3 border-b border-slate-200 bg-slate-100/70 p-1.5 gap-1.5 text-xs font-bold">
          <button
            type="button"
            onClick={() => setActiveCategory("mobile")}
            className={`flex items-center justify-center gap-2 py-2.5 rounded-lg transition ${
              activeCategory === "mobile"
                ? "bg-white text-emerald-800 shadow-xs border border-slate-200"
                : "text-slate-600 hover:text-slate-900 hover:bg-white/50"
            }`}
          >
            <Smartphone className="w-4 h-4 text-emerald-600" />
            <span>Mobile Banking</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveCategory("card")}
            className={`flex items-center justify-center gap-2 py-2.5 rounded-lg transition ${
              activeCategory === "card"
                ? "bg-white text-emerald-800 shadow-xs border border-slate-200"
                : "text-slate-600 hover:text-slate-900 hover:bg-white/50"
            }`}
          >
            <CreditCard className="w-4 h-4 text-emerald-600" />
            <span>Cards (Visa/MC)</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveCategory("netbanking")}
            className={`flex items-center justify-center gap-2 py-2.5 rounded-lg transition ${
              activeCategory === "netbanking"
                ? "bg-white text-emerald-800 shadow-xs border border-slate-200"
                : "text-slate-600 hover:text-slate-900 hover:bg-white/50"
            }`}
          >
            <Building className="w-4 h-4 text-emerald-600" />
            <span>Net Banking</span>
          </button>
        </div>

        {/* Tab Content Body */}
        <div className="p-6 flex-1">
          {errorMsg && (
            <div className="mb-4 bg-red-50 border border-red-200 text-red-700 rounded-xl p-3 text-sm flex items-start gap-2">
              <AlertCircle className="w-5 h-5 shrink-0 mt-0.5" />
              <span>{errorMsg}</span>
            </div>
          )}

          {successMsg && (
            <div className="mb-4 bg-emerald-50 border border-emerald-300 text-emerald-800 rounded-xl p-3 text-sm flex items-start gap-2">
              <CheckCircle2 className="w-5 h-5 shrink-0 mt-0.5 text-emerald-600" />
              <span>{successMsg} Redirecting to your official receipt...</span>
            </div>
          )}

          {/* TAB 1: MOBILE BANKING (bKash / Nagad / Rocket / Upay) */}
          {activeCategory === "mobile" && (
            <div className="space-y-5">
              <div>
                <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-2">
                  Select Mobile Wallet Channel:
                </label>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                  {MOBILE_CHANNELS.map((ch) => {
                    const isSelected = selectedMobileChannel === ch.id;
                    return (
                      <button
                        key={ch.id}
                        type="button"
                        onClick={() => setSelectedMobileChannel(ch.id)}
                        className={`p-3 rounded-xl border text-left transition flex flex-col justify-between ${
                          isSelected
                            ? `${ch.color} ring-2 ring-emerald-500/50 shadow-xs`
                            : "border-slate-200 hover:border-slate-300 bg-white"
                        }`}
                      >
                        <div className="flex items-center justify-between mb-1">
                          <span className={`text-xs px-2 py-0.5 rounded font-black ${ch.badgeBg}`}>
                            {ch.logoText}
                          </span>
                          {isSelected && <CheckCircle2 className="w-4 h-4 text-emerald-600" />}
                        </div>
                        <div className="text-xs font-bold text-slate-800">{ch.name}</div>
                        <div className="text-[10px] text-slate-500">{ch.subtitle}</div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Interactive Wallet Phone & PIN / OTP inputs */}
              <div className="bg-slate-50 rounded-xl p-4 border border-slate-200 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-slate-700">
                    {selectedMobileChannel} Account Details (Sandbox Simulator)
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setMobileNumber("01711223344");
                      setMobilePin("1234");
                      setIsOtpStep(true);
                    }}
                    className="text-[11px] text-emerald-600 hover:underline font-semibold"
                  >
                    Auto-Fill Test Account
                  </button>
                </div>

                {!isOtpStep ? (
                  <div>
                    <label className="block text-xs text-slate-600 mb-1 font-medium">
                      Your {selectedMobileChannel} Account Number
                    </label>
                    <input
                      type="text"
                      value={mobileNumber}
                      onChange={(e) => setMobileNumber(e.target.value)}
                      placeholder="e.g. 017XXXXXXXX"
                      className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm font-mono focus:ring-2 focus:ring-emerald-500 focus:outline-hidden"
                    />
                    <p className="text-[11px] text-slate-500 mt-1">
                      By clicking Next, an authentic SMS OTP will be simulated.
                    </p>
                  </div>
                ) : (
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs text-slate-600 mb-1 font-medium">
                        6-Digit OTP Code
                      </label>
                      <input
                        type="text"
                        value={otpCode}
                        onChange={(e) => setOtpCode(e.target.value)}
                        placeholder="789123"
                        className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm font-mono focus:ring-2 focus:ring-emerald-500 focus:outline-hidden"
                      />
                    </div>
                    <div>
                      <label className="block text-xs text-slate-600 mb-1 font-medium">
                        Wallet PIN
                      </label>
                      <input
                        type="password"
                        value={mobilePin}
                        onChange={(e) => setMobilePin(e.target.value)}
                        placeholder="****"
                        className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm font-mono focus:ring-2 focus:ring-emerald-500 focus:outline-hidden"
                      />
                    </div>
                  </div>
                )}

                <div className="flex gap-2 pt-1">
                  {!isOtpStep ? (
                    <button
                      type="button"
                      onClick={() => setIsOtpStep(true)}
                      className="px-4 py-1.5 bg-slate-800 text-white rounded-lg text-xs font-semibold hover:bg-slate-700 transition"
                    >
                      Next: Verify OTP
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setIsOtpStep(false)}
                      className="px-3 py-1.5 border border-slate-300 text-slate-700 rounded-lg text-xs font-semibold hover:bg-slate-100 transition"
                    >
                      Change Number
                    </button>
                  )}
                </div>
              </div>

              {/* Action Buttons */}
              <div className="pt-2 flex flex-col sm:flex-row gap-3">
                <button
                  type="button"
                  disabled={isProcessing}
                  onClick={() => handleCompletePayment(selectedMobileChannel)}
                  className="flex-1 bg-gradient-to-r from-emerald-600 to-teal-700 text-white font-bold py-3 px-5 rounded-xl text-sm shadow-md hover:from-emerald-700 hover:to-teal-800 transition flex items-center justify-center gap-2 disabled:opacity-50"
                >
                  {isProcessing ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>Processing SSLCommerz Payment...</span>
                    </>
                  ) : (
                    <>
                      <Lock className="w-4 h-4" />
                      <span>Confirm & Pay ৳{amount.toFixed(2)} with {selectedMobileChannel}</span>
                    </>
                  )}
                </button>
              </div>
            </div>
          )}

          {/* TAB 2: CREDIT / DEBIT CARDS */}
          {activeCategory === "card" && (
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-slate-700 uppercase tracking-wider">
                  Visa / Mastercard / AMEX / Nexus
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setCardNumber("4111 2222 3333 4444");
                    setCardExpiry("12/28");
                    setCardCvv("567");
                  }}
                  className="text-[11px] text-emerald-600 hover:underline font-semibold"
                >
                  Fill Demo Visa
                </button>
              </div>

              <div>
                <label className="block text-xs text-slate-600 mb-1 font-medium">Card Number</label>
                <div className="relative">
                  <input
                    type="text"
                    value={cardNumber}
                    onChange={(e) => setCardNumber(e.target.value)}
                    placeholder="4111 2222 3333 4444"
                    className="w-full pl-10 pr-3 py-2 border border-slate-300 rounded-lg text-sm font-mono focus:ring-2 focus:ring-emerald-500 focus:outline-hidden"
                  />
                  <CreditCard className="w-4 h-4 text-slate-400 absolute left-3 top-3" />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs text-slate-600 mb-1 font-medium">Expiration</label>
                  <input
                    type="text"
                    value={cardExpiry}
                    onChange={(e) => setCardExpiry(e.target.value)}
                    placeholder="MM/YY"
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm font-mono focus:ring-2 focus:ring-emerald-500 focus:outline-hidden"
                  />
                </div>
                <div>
                  <label className="block text-xs text-slate-600 mb-1 font-medium">CVV / CVC</label>
                  <input
                    type="password"
                    value={cardCvv}
                    onChange={(e) => setCardCvv(e.target.value)}
                    placeholder="***"
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm font-mono focus:ring-2 focus:ring-emerald-500 focus:outline-hidden"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs text-slate-600 mb-1 font-medium">Cardholder Name</label>
                <input
                  type="text"
                  value={cardHolder}
                  onChange={(e) => setCardHolder(e.target.value)}
                  placeholder="Cardholder Name"
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm focus:ring-2 focus:ring-emerald-500 focus:outline-hidden"
                />
              </div>

              <button
                type="button"
                disabled={isProcessing}
                onClick={() => handleCompletePayment("Card (Visa/Mastercard)")}
                className="w-full bg-gradient-to-r from-emerald-600 to-teal-700 text-white font-bold py-3 px-5 rounded-xl text-sm shadow-md hover:from-emerald-700 hover:to-teal-800 transition flex items-center justify-center gap-2 disabled:opacity-50"
              >
                {isProcessing ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Authorizing Card Transaction...</span>
                  </>
                ) : (
                  <>
                    <Lock className="w-4 h-4" />
                    <span>Pay ৳{amount.toFixed(2)} with Card</span>
                  </>
                )}
              </button>
            </div>
          )}

          {/* TAB 3: NET BANKING */}
          {activeCategory === "netbanking" && (
            <div className="space-y-4">
              <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider">
                Select Partner Internet Banking:
              </label>
              <div className="grid grid-cols-2 gap-3">
                {[
                  { name: "Citytouch (City Bank)", code: "City Bank" },
                  { name: "Islami Bank Bangladesh", code: "IBBL" },
                  { name: "BRAC Bank Internet Banking", code: "BRAC Bank" },
                  { name: "Dutch-Bangla Bank (Nexus Gateway)", code: "DBBL Nexus" },
                ].map((b) => (
                  <button
                    key={b.code}
                    type="button"
                    onClick={() => handleCompletePayment(`Net Banking (${b.code})`)}
                    className="p-3 border border-slate-200 rounded-xl text-left hover:border-emerald-500 hover:bg-emerald-50/40 transition flex items-center justify-between"
                  >
                    <div>
                      <div className="text-xs font-bold text-slate-800">{b.name}</div>
                      <div className="text-[10px] text-slate-500">Direct Account Debit</div>
                    </div>
                    <ArrowLeft className="w-4 h-4 text-emerald-600 rotate-180" />
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Footer info & Cancel */}
        <div className="bg-slate-50 border-t border-slate-200 px-6 py-4 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-slate-500">
          <button
            type="button"
            onClick={handleCancel}
            className="flex items-center gap-1.5 text-slate-600 hover:text-red-600 transition font-medium"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Cancel and return to bills</span>
          </button>

          <div className="flex items-center gap-2">
            <span>Powered by</span>
            <span className="font-extrabold tracking-tight text-slate-800">
              SSL<span className="text-emerald-600">COMMERZ</span>
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}

export default function SSLCommerzSandboxPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-slate-900 flex items-center justify-center text-white">
          <Loader2 className="w-8 h-8 animate-spin text-emerald-400" />
        </div>
      }
    >
      <SSLCommerzSandboxContent />
    </Suspense>
  );
}
