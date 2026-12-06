"use client";

import React, { useEffect, useState } from "react";
import {
  X,
  ShieldCheck,
  Smartphone,
  CreditCard,
  Lock,
  CheckCircle2,
  AlertCircle,
  Loader2,
  Sparkles,
  KeyRound,
  ArrowRight,
  Banknote,
} from "lucide-react";

export type SandboxGatewayType = "bKash" | "Nagad" | "SSLCommerz Online" | "Card / POS" | "Cash";

export interface SandboxPaymentResult {
  payment_method: string;
  transaction_ref: string;
  paid_amount: number;
}

export interface PaymentSandboxModalProps {
  isOpen: boolean;
  onClose: () => void;
  amount: number;
  title?: string;
  referenceLabel?: string;
  defaultMethod?: "bkash" | "nagad" | "sslcommerz" | "card" | string;
  initialMethod?: string;
  doctorName?: string;
  appointmentSummary?: string;
  onSuccess?: (result: SandboxPaymentResult) => Promise<void> | void;
  onPaymentSuccess?: (result: SandboxPaymentResult) => Promise<void> | void;
}

function normalizeGateway(method: string): SandboxGatewayType {
  const lower = (method || "").toLowerCase();
  if (lower.includes("cash")) return "Cash";
  if (lower.includes("nagad")) return "Nagad";
  if (lower.includes("bkash")) return "bKash";
  if (lower.includes("card") || lower.includes("pos")) return "Card / POS";
  return "SSLCommerz Online";
}

function generateTxnRef(gateway: SandboxGatewayType): string {
  const rand = Math.floor(100000 + Math.random() * 900000);
  if (gateway === "Cash") return `CASH-TXN-${rand}`;
  if (gateway === "bKash") return `BKASH-TXN-${rand}`;
  if (gateway === "Nagad") return `NAGAD-TXN-${rand}`;
  if (gateway === "Card / POS") return `CARD-TXN-${rand}`;
  return `SSLCZ-TXN-${rand}`;
}

export const PaymentSandboxModal: React.FC<PaymentSandboxModalProps> = ({
  isOpen,
  onClose,
  amount,
  title,
  referenceLabel,
  defaultMethod,
  initialMethod,
  doctorName,
  appointmentSummary,
  onSuccess,
  onPaymentSuccess,
}) => {
  const effectiveInitialMethod = initialMethod || defaultMethod || "bKash";
  const [gateway, setGateway] = useState<SandboxGatewayType>(normalizeGateway(effectiveInitialMethod));
  const [mfsStep, setMfsStep] = useState<1 | 2 | 3>(1);

  // bKash / Nagad MFS inputs
  const [walletMobile, setWalletMobile] = useState("01712345678");
  const [otpCode, setOtpCode] = useState("123456");
  const [pinCode, setPinCode] = useState("12345");

  // Card / SSLCommerz inputs
  const [cardNumber, setCardNumber] = useState("4242 4242 4242 4242");
  const [cardExpiry, setCardExpiry] = useState("12/28");
  const [cardCvv, setCardCvv] = useState("123");
  const [cardOtp, setCardOtp] = useState("123456");

  const [simulateFail, setSimulateFail] = useState(false);
  const [gatewayError, setGatewayError] = useState<string | null>(null);
  const [phase, setPhase] = useState<"INPUT" | "VERIFYING" | "VERIFIED">("INPUT");
  const [verifiedRef, setVerifiedRef] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setGateway(normalizeGateway(effectiveInitialMethod));
    setMfsStep(1);
    setWalletMobile("01712345678");
    setOtpCode("123456");
    setPinCode("12345");
    setCardNumber("4242 4242 4242 4242");
    setCardExpiry("12/28");
    setCardCvv("123");
    setCardOtp("123456");
    setSimulateFail(false);
    setGatewayError(null);
    setPhase("INPUT");
    setVerifiedRef(null);
  }, [isOpen, effectiveInitialMethod]);

  if (!isOpen) return null;

  const isCash = gateway === "Cash";
  const isMfs = gateway === "bKash" || gateway === "Nagad";

  const headerGradient =
    gateway === "Cash"
      ? "from-emerald-700 via-emerald-600 to-teal-700"
      : gateway === "bKash"
      ? "from-[#E2136E] via-[#C91162] to-[#9E0B4B]"
      : gateway === "Nagad"
      ? "from-[#ED1C24] via-[#F25C19] to-[#F7941D]"
      : gateway === "Card / POS"
      ? "from-slate-900 via-slate-800 to-slate-700"
      : "from-indigo-800 via-blue-700 to-sky-700";

  const handleMfsNext = () => {
    setGatewayError(null);
    if (mfsStep === 1) {
      const cleaned = walletMobile.replace(/\s|-/g, "");
      if (!/^01[3-9]\d{8}$/.test(cleaned)) {
        setGatewayError("Enter a valid 11-digit Bangladesh wallet mobile number (01XXXXXXXXX).");
        return;
      }
      setMfsStep(2);
      return;
    }
    if (mfsStep === 2) {
      if (!/^\d{6}$/.test(otpCode.trim())) {
        setGatewayError("Enter the 6-digit verification OTP (Sandbox demo: 123456).");
        return;
      }
      setMfsStep(3);
    }
  };

  const handleConfirmGatewayPayment = (e: React.FormEvent) => {
    e.preventDefault();
    setGatewayError(null);

    if (isCash) {
      // Cash settlement requires no digital OTP or card PIN
    } else if (isMfs) {
      if (mfsStep < 3) {
        handleMfsNext();
        return;
      }
      if (!/^\d{5}$/.test(pinCode.trim())) {
        setGatewayError("Enter your 5-digit MFS PIN (Sandbox demo: 12345).");
        return;
      }
    } else {
      const digitsOnly = cardNumber.replace(/\s|-/g, "");
      if (digitsOnly.length < 16) {
        setGatewayError("Enter a valid 16-digit card number (Demo: 4242 4242 4242 4242).");
        return;
      }
      if (!/^\d{2}\/\d{2}$/.test(cardExpiry.trim())) {
        setGatewayError("Enter valid expiry MM/YY (Demo: 12/28).");
        return;
      }
      if (!/^\d{3,4}$/.test(cardCvv.trim())) {
        setGatewayError("Enter valid 3 or 4 digit CVV (Demo: 123).");
        return;
      }
      if (!/^\d{6}$/.test(cardOtp.trim())) {
        setGatewayError("Enter 6-digit 3DS OTP code (Demo: 123456).");
        return;
      }
    }

    setPhase("VERIFYING");

    setTimeout(() => {
      if (simulateFail) {
        setPhase("INPUT");
        setGatewayError(
          `Sandbox Gateway Declined (${gateway}): Insufficient balance or simulated payment failure. Turn off "Simulate Failed Payment" and retry.`
        );
        return;
      }

      const txnRef = generateTxnRef(gateway);
      setVerifiedRef(txnRef);
      setPhase("VERIFIED");

      setTimeout(async () => {
        try {
          const cb = onSuccess || onPaymentSuccess;
          if (cb) {
            await cb({
              payment_method: gateway,
              transaction_ref: txnRef,
              paid_amount: amount,
            });
          }
        } catch (cbErr: any) {
          setPhase("INPUT");
          setGatewayError(
            cbErr?.message || "Payment verified in sandbox, but server confirmation failed. Please retry."
          );
        }
      }, 600);
    }, 950);
  };

  return (
    <div className="fixed inset-0 z-[110] bg-slate-950/65 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="bg-white rounded-3xl w-full max-w-md shadow-2xl border border-slate-200 overflow-hidden animate-fadeIn">
        {/* Branded Gateway Header */}
        <div className={`bg-gradient-to-r ${headerGradient} px-6 py-5 text-white`}>
          <div className="flex items-start justify-between gap-3">
            <div>
              <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-white/20 text-[10px] font-extrabold uppercase tracking-wider mb-1.5">
                <ShieldCheck className="w-3 h-3" />
                <span>Sandbox Payment Gateway</span>
              </div>
              <h3 className="text-lg font-black tracking-tight">{gateway} Checkout</h3>
              <p className="text-xs text-white/85 mt-0.5">
                Merchant: <strong>Mir Health</strong>
                {doctorName ? ` • ${doctorName}` : ""}
              </p>
            </div>
            <button
              type="button"
              disabled={phase === "VERIFYING" || phase === "VERIFIED"}
              onClick={onClose}
              className="p-1.5 rounded-lg bg-white/15 hover:bg-white/25 text-white transition disabled:opacity-40"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="mt-4 bg-black/20 border border-white/15 rounded-2xl px-4 py-3 flex items-center justify-between">
            <div>
              <span className="text-[10px] uppercase font-bold tracking-wider text-white/75 block">
                {title || "Payable Amount"}
              </span>
              <span className="text-[11px] text-white/90 truncate max-w-[210px] block">
                {referenceLabel || appointmentSummary || "Prepaid Hospital Checkout"}
              </span>
            </div>
            <span className="text-2xl font-black font-mono tracking-tight">
              ৳{amount.toLocaleString()}
            </span>
          </div>
        </div>

        {/* Gateway Switcher Pills */}
        {phase === "INPUT" && (
          <div className="px-6 pt-4 pb-1 flex flex-wrap gap-1.5 bg-slate-50 border-b border-slate-100">
            {(["bKash", "Nagad", "SSLCommerz Online", "Card / POS", "Cash"] as SandboxGatewayType[]).map(
              (gw) => (
                <button
                  key={gw}
                  type="button"
                  onClick={() => {
                    setGateway(gw);
                    setMfsStep(1);
                    setGatewayError(null);
                  }}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border transition ${
                    gateway === gw
                      ? "bg-slate-900 text-white border-slate-900 shadow-2xs"
                      : "bg-white text-slate-600 border-slate-200 hover:border-slate-300"
                  }`}
                >
                  {gw}
                </button>
              )
            )}
          </div>
        )}

        {/* Modal Body */}
        <div className="p-6">
          {phase === "VERIFYING" ? (
            <div className="py-10 flex flex-col items-center text-center space-y-3">
              <Loader2 className="w-10 h-10 text-emerald-600 animate-spin" />
              <div>
                <p className="text-sm font-extrabold text-slate-900">
                  Verifying payment with gateway...
                </p>
                <p className="text-xs text-slate-500 mt-1">
                  Authorizing ৳{amount.toLocaleString()} via {gateway} Sandbox
                </p>
              </div>
            </div>
          ) : phase === "VERIFIED" ? (
            <div className="py-8 flex flex-col items-center text-center space-y-3">
              <div className="w-14 h-14 rounded-full bg-emerald-100 text-emerald-600 flex items-center justify-center border border-emerald-200">
                <CheckCircle2 className="w-8 h-8" />
              </div>
              <div>
                <h4 className="text-base font-extrabold text-emerald-800">
                  Payment Verified &amp; Completed
                </h4>
                <p className="text-xs text-slate-600 mt-1">
                  Locking your consultation slot with Mir Health...
                </p>
              </div>
              {verifiedRef && (
                <div className="px-3.5 py-1.5 rounded-xl bg-emerald-50 border border-emerald-200 font-mono text-xs font-bold text-emerald-900">
                  TXN ID: {verifiedRef}
                </div>
              )}
            </div>
          ) : (
            <form onSubmit={handleConfirmGatewayPayment} className="space-y-4">
              {gatewayError && (
                <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl text-xs font-semibold text-rose-800 flex items-start gap-2">
                  <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                  <span>{gatewayError}</span>
                </div>
              )}

              {isCash ? (
                <div className="p-4 rounded-2xl bg-emerald-50 border border-emerald-200 flex items-start gap-3 text-xs text-emerald-950">
                  <div className="w-9 h-9 rounded-xl bg-emerald-600 text-white flex items-center justify-center shrink-0">
                    <Banknote className="w-5 h-5" />
                  </div>
                  <div className="space-y-1">
                    <p className="font-bold text-emerald-900">Direct Cash Counter Settlement</p>
                    <p className="text-emerald-800/90 leading-relaxed">
                      Confirm cash payment of <strong>৳{amount.toLocaleString()}</strong> without OTP or PIN. A verified{" "}
                      <code className="font-mono font-bold">CASH-TXN</code> receipt reference will be issued immediately.
                    </p>
                  </div>
                </div>
              ) : isMfs ? (
                <>
                  {/* MFS Step Indicator */}
                  <div className="flex items-center justify-between text-[11px] font-bold text-slate-500 bg-slate-50 px-3 py-2 rounded-xl border border-slate-200">
                    <span className={mfsStep === 1 ? "text-slate-900" : "text-emerald-700"}>
                      1. Wallet Number
                    </span>
                    <ArrowRight className="w-3 h-3" />
                    <span className={mfsStep === 2 ? "text-slate-900" : mfsStep > 2 ? "text-emerald-700" : ""}>
                      2. OTP (123456)
                    </span>
                    <ArrowRight className="w-3 h-3" />
                    <span className={mfsStep === 3 ? "text-slate-900" : ""}>
                      3. PIN (12345)
                    </span>
                  </div>

                  {mfsStep === 1 && (
                    <div>
                      <label className="text-xs font-bold text-slate-700 block mb-1.5">
                        Step 1: {gateway} Account Mobile Number *
                      </label>
                      <div className="relative">
                        <Smartphone className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                        <input
                          type="tel"
                          maxLength={11}
                          value={walletMobile}
                          onChange={(e) => setWalletMobile(e.target.value)}
                          placeholder="01XXXXXXXXX"
                          className="w-full pl-9 pr-3 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm font-mono font-bold text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                        />
                      </div>
                      <p className="text-[11px] text-slate-500 mt-1">
                        Enter 11-digit BD mobile number (Sandbox pre-filled: <code className="font-mono">01712345678</code>)
                      </p>
                    </div>
                  )}

                  {mfsStep === 2 && (
                    <div>
                      <label className="text-xs font-bold text-slate-700 block mb-1.5">
                        Step 2: Enter 6-Digit Verification OTP *
                      </label>
                      <div className="relative">
                        <KeyRound className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                        <input
                          type="text"
                          maxLength={6}
                          value={otpCode}
                          onChange={(e) => setOtpCode(e.target.value)}
                          placeholder="123456"
                          className="w-full pl-9 pr-3 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm font-mono font-bold tracking-widest text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                        />
                      </div>
                      <p className="text-[11px] text-slate-500 mt-1">
                        Wallet: <span className="font-mono font-semibold">{walletMobile}</span> • Demo OTP:{" "}
                        <code className="font-mono font-bold text-emerald-700">123456</code>
                      </p>
                    </div>
                  )}

                  {mfsStep === 3 && (
                    <div>
                      <label className="text-xs font-bold text-slate-700 block mb-1.5">
                        Step 3: Enter 5-Digit {gateway} PIN *
                      </label>
                      <div className="relative">
                        <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                        <input
                          type="password"
                          maxLength={5}
                          value={pinCode}
                          onChange={(e) => setPinCode(e.target.value)}
                          placeholder="•••••"
                          className="w-full pl-9 pr-3 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm font-mono font-bold tracking-widest text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                        />
                      </div>
                      <p className="text-[11px] text-slate-500 mt-1">
                        Demo Sandbox PIN: <code className="font-mono font-bold text-emerald-700">12345</code>
                      </p>
                    </div>
                  )}
                </>
              ) : (
                <>
                  {/* SSLCommerz / Card Sandbox Form */}
                  <div>
                    <label className="text-xs font-bold text-slate-700 block mb-1">
                      Card Number *
                    </label>
                    <div className="relative">
                      <CreditCard className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                      <input
                        type="text"
                        value={cardNumber}
                        onChange={(e) => setCardNumber(e.target.value)}
                        placeholder="4242 4242 4242 4242"
                        className="w-full pl-9 pr-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-mono font-bold text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                      />
                    </div>
                    <p className="text-[10px] text-slate-400 mt-0.5 font-mono">
                      Demo Card: 4242 •••• •••• 4242
                    </p>
                  </div>

                  <div className="grid grid-cols-3 gap-2.5">
                    <div>
                      <label className="text-[11px] font-bold text-slate-700 block mb-1">
                        Expiry *
                      </label>
                      <input
                        type="text"
                        maxLength={5}
                        value={cardExpiry}
                        onChange={(e) => setCardExpiry(e.target.value)}
                        placeholder="12/28"
                        className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-mono font-bold text-slate-900"
                      />
                    </div>
                    <div>
                      <label className="text-[11px] font-bold text-slate-700 block mb-1">
                        CVV *
                      </label>
                      <input
                        type="password"
                        maxLength={4}
                        value={cardCvv}
                        onChange={(e) => setCardCvv(e.target.value)}
                        placeholder="123"
                        className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-mono font-bold text-slate-900"
                      />
                    </div>
                    <div>
                      <label className="text-[11px] font-bold text-slate-700 block mb-1">
                        3DS OTP *
                      </label>
                      <input
                        type="text"
                        maxLength={6}
                        value={cardOtp}
                        onChange={(e) => setCardOtp(e.target.value)}
                        placeholder="123456"
                        className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-mono font-bold text-slate-900"
                      />
                    </div>
                  </div>
                </>
              )}

              {/* Test Failure Simulation Toggle */}
              <label className="clickable-trigger flex items-center justify-between p-2.5 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-600">
                <span className="font-medium">Simulate Failed Payment (QA Test)</span>
                <input
                  type="checkbox"
                  checked={simulateFail}
                  onChange={(e) => setSimulateFail(e.target.checked)}
                  className="rounded border-slate-300 text-rose-600 focus:ring-rose-500"
                />
              </label>

              {/* Footer Actions */}
              <div className="pt-2 flex items-center justify-between gap-2.5">
                {isMfs && mfsStep > 1 ? (
                  <button
                    type="button"
                    onClick={() => {
                      setMfsStep((s) => (s === 3 ? 2 : 1));
                      setGatewayError(null);
                    }}
                    className="px-4 py-2.5 border border-slate-200 rounded-xl text-xs font-semibold text-slate-700 hover:bg-slate-50 transition"
                  >
                    Back
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={onClose}
                    className="px-4 py-2.5 border border-slate-200 rounded-xl text-xs font-semibold text-slate-700 hover:bg-slate-50 transition"
                  >
                    Cancel
                  </button>
                )}

                {isMfs && mfsStep < 3 ? (
                  <button
                    type="button"
                    onClick={handleMfsNext}
                    className={`flex-1 py-2.5 px-5 rounded-xl text-white text-xs font-bold shadow-md flex items-center justify-center gap-1.5 transition ${
                      gateway === "bKash"
                        ? "bg-[#E2136E] hover:bg-[#c5105f]"
                        : "bg-[#ED1C24] hover:bg-[#d31820]"
                    }`}
                  >
                    <span>Proceed</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                ) : (
                  <button
                    type="submit"
                    className={`flex-1 py-2.5 px-5 rounded-xl text-white text-xs font-bold shadow-md flex items-center justify-center gap-1.5 transition ${
                      gateway === "bKash"
                        ? "bg-[#E2136E] hover:bg-[#c5105f]"
                        : gateway === "Nagad"
                        ? "bg-[#ED1C24] hover:bg-[#d31820]"
                        : "bg-emerald-600 hover:bg-emerald-700"
                    }`}
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                    <span>
                      {isCash
                        ? "Confirm Cash Payment"
                        : isMfs
                        ? "Confirm Payment"
                        : "Authorize Payment"}
                    </span>
                  </button>
                )}
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
};
