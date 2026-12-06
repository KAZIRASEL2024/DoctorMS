"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { apiClient } from "@/lib/api-client";
import { useBranding } from "@/lib/branding-context";
import {
  MessageCircle,
  X,
  Send,
  Stethoscope,
  FlaskConical,
  Building2,
  PhoneCall,
  Calendar,
  Bot,
  User as UserIcon,
} from "lucide-react";

interface DoctorCard {
  id: string;
  name: string;
  specialization: string;
  qualifications?: string;
  chamber_location?: string | null;
  visiting_days: string;
  visiting_hours: string;
  consultation_fee_bdt: number;
  follow_up_fee_bdt: number;
  current_status?: string;
}

interface LabTestCard {
  id: string;
  test_code: string;
  test_name: string;
  category: string;
  price_bdt: number;
  room_number?: string;
  report_delivery_time?: string;
}

interface UnitCard {
  id: string;
  unit_name: string;
  category: string;
  floor?: string | null;
  daily_price_bdt: number;
  status: string;
}

interface ChatAnswer {
  intent: string;
  text: string;
  doctors?: DoctorCard[];
  tests?: LabTestCard[];
  units?: UnitCard[];
  general_services?: string[];
  clinic?: {
    name: string;
    phone: string;
    email: string;
    address: string;
    hours: string;
  };
  suggestions?: string[];
}

interface ChatMessage {
  id: string;
  role: "bot" | "user";
  text?: string;
  answer?: ChatAnswer;
}

const QUICK_CHIPS = [
  { label: "Available Doctors & Fees", icon: Stethoscope },
  { label: "Diagnostic Lab Tests", icon: FlaskConical },
  { label: "Hospital Facilities & Units", icon: Building2 },
  { label: "Hotline & Visiting Hours", icon: PhoneCall },
];

const WELCOME_TEXT =
  "Assalamu Alaikum! Welcome to the hospital assistant. I can help you find doctors & fees, lab tests, facilities & beds, and contact / visiting hours. How can I assist you today?";

export default function HospitalChatbotWidget() {
  const { settings } = useBranding();
  const [isOpen, setIsOpen] = useState(false);
  const [isDark, setIsDark] = useState(false);
  const [input, setInput] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [messages, setMessages] = useState<ChatMessage[]>([
    { id: "welcome", role: "bot", text: WELCOME_TEXT },
  ]);
  const scrollRef = useRef<HTMLDivElement>(null);

  // Position (top-left based) persisted in localStorage; null = default bottom-right anchor
  const [pos, setPos] = useState<{ x: number; y: number } | null>(null);
  const posRef = useRef<{ x: number; y: number } | null>(null);
  const dragRef = useRef<{
    mode: "launcher" | "header";
    startX: number;
    startY: number;
    originX: number;
    originY: number;
    moved: boolean;
  } | null>(null);
  const [isDragging, setIsDragging] = useState(false);

  const brandColor = settings?.primary_color || "#059669";

  // Load persisted position + chat history
  useEffect(() => {
    try {
      const rawPos = localStorage.getItem("hcw-pos");
      if (rawPos) {
        const parsed = JSON.parse(rawPos);
        if (typeof parsed?.x === "number" && typeof parsed?.y === "number") {
          setPos(parsed);
          posRef.current = parsed;
        }
      }
    } catch {}

    try {
      const rawMsgs = sessionStorage.getItem("hcw-messages");
      if (rawMsgs) {
        const parsed = JSON.parse(rawMsgs);
        if (Array.isArray(parsed) && parsed.length > 0) {
          setMessages(parsed);
        }
      }
    } catch {}
  }, []);

  // Persist chat history
  useEffect(() => {
    try {
      sessionStorage.setItem("hcw-messages", JSON.stringify(messages));
    } catch {}
  }, [messages]);

  const clampToViewport = (x: number, y: number, w: number, h: number) => {
    const vw = typeof window !== "undefined" ? window.innerWidth : 1024;
    const vh = typeof window !== "undefined" ? window.innerHeight : 768;
    const maxX = Math.max(8, vw - w - 8);
    const maxY = Math.max(8, vh - h - 8);
    return {
      x: Math.min(Math.max(8, x), maxX),
      y: Math.min(Math.max(8, y), maxY),
    };
  };

  const onPointerDown = (mode: "launcher" | "header") => (e: React.PointerEvent) => {
    if (e.button !== 0 && e.pointerType === "mouse") return;
    const rect =
      mode === "launcher"
        ? (e.currentTarget as HTMLElement).getBoundingClientRect()
        : (e.currentTarget as HTMLElement).getBoundingClientRect();
    const origin = posRef.current || {
      x: rect.left,
      y: rect.top,
    };
    dragRef.current = {
      mode,
      startX: e.clientX,
      startY: e.clientY,
      originX: origin.x,
      originY: origin.y,
      moved: false,
    };
    (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId);
  };

  const onPointerMove = (e: React.PointerEvent) => {
    const d = dragRef.current;
    if (!d) return;
    const dx = e.clientX - d.startX;
    const dy = e.clientY - d.startY;
    if (!d.moved && Math.hypot(dx, dy) <= 4) return;
    d.moved = true;
    setIsDragging(true);
    const target = e.currentTarget as HTMLElement;
    const w = target.offsetWidth || (d.mode === "launcher" ? 56 : 380);
    const h = target.offsetHeight || (d.mode === "launcher" ? 56 : 60);
    const next = clampToViewport(d.originX + dx, d.originY + dy, w, h);
    setPos(next);
    posRef.current = next;
  };

  const onPointerUp = (mode: "launcher" | "header") => (e: React.PointerEvent) => {
    const d = dragRef.current;
    (e.currentTarget as HTMLElement).releasePointerCapture?.(e.pointerId);
    dragRef.current = null;
    setIsDragging(false);
    if (!d) return;
    if (!d.moved && mode === "launcher") {
      setIsOpen((o) => !o);
    } else if (d.moved) {
      try {
        localStorage.setItem("hcw-pos", JSON.stringify(posRef.current));
      } catch {}
    }
  };

  const resetPosition = () => {
    setPos(null);
    posRef.current = null;
    try {
      localStorage.removeItem("hcw-pos");
    } catch {}
  };

  useEffect(() => {
    const stored = localStorage.getItem("hcw-theme");
    if (stored === "dark") setIsDark(true);
    else if (stored === "light") setIsDark(false);
    else if (typeof window !== "undefined" && window.matchMedia) {
      setIsDark(window.matchMedia("(prefers-color-scheme: dark)").matches);
    }
  }, []);

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages, isLoading, isOpen]);

  const toggleTheme = () => {
    setIsDark((d) => {
      const next = !d;
      localStorage.setItem("hcw-theme", next ? "dark" : "light");
      return next;
    });
  };

  const sendMessage = async (text: string) => {
    const clean = text.trim();
    if (!clean || isLoading) return;

    const userMsg: ChatMessage = {
      id: `u-${Date.now()}`,
      role: "user",
      text: clean,
    };
    setMessages((prev) => [...prev, userMsg]);
    setInput("");
    setIsLoading(true);

    try {
      const answer = await apiClient<ChatAnswer>("/public/chatbot", {
        method: "POST",
        body: JSON.stringify({ message: clean }),
      });
      setMessages((prev) => [
        ...prev,
        { id: `b-${Date.now()}`, role: "bot", answer },
      ]);
    } catch (err: any) {
      setMessages((prev) => [
        ...prev,
        {
          id: `b-${Date.now()}`,
          role: "bot",
          text:
            err?.message ||
            "Sorry, I'm having trouble reaching the hospital data right now. Please try again or call our hotline.",
        },
      ]);
    } finally {
      setIsLoading(false);
    }
  };

  const onSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    sendMessage(input);
  };

  const shell = isDark
    ? "bg-slate-900 text-slate-100 border-slate-700"
    : "bg-white text-slate-900 border-slate-200";
  const bubbleBot = isDark ? "bg-slate-800 text-slate-100" : "bg-slate-100 text-slate-800";
  const bubbleUser = "text-white";

  const containerStyle: React.CSSProperties = pos
    ? { left: pos.x, top: pos.y, right: "auto", bottom: "auto" }
    : { right: 24, bottom: 24 };

  return (
    <div
      className="fixed z-[9999] flex flex-col items-end gap-3"
      style={containerStyle}
    >
      {isOpen && (
        <div
          className={`w-[calc(100vw-2rem)] max-w-[380px] sm:max-w-[400px] h-[70vh] max-h-[calc(100vh-110px)] flex flex-col rounded-2xl shadow-2xl border overflow-hidden ${shell}`}
        >
          {/* Header */}
          <div
            className="flex items-center justify-between px-4 py-3 text-white cursor-grab active:cursor-grabbing touch-none select-none"
            style={{ backgroundColor: brandColor }}
            onPointerDown={onPointerDown("header")}
            onPointerMove={onPointerMove}
            onPointerUp={onPointerUp("header")}
          >
            <div className="flex items-center gap-2">
              <div className="w-9 h-9 rounded-full bg-white/20 flex items-center justify-center">
                <Bot className="w-5 h-5" />
              </div>
              <div>
                <div className="font-bold text-sm leading-tight">
                  {settings?.hospital_name || "Hospital Assistant"}
                </div>
                <div className="text-[11px] text-white/80 flex items-center gap-1">
                  <span className="w-2 h-2 rounded-full bg-emerald-300 inline-block" />
                  Online • Live hospital data
                </div>
              </div>
            </div>
            <div className="flex items-center gap-1">
              <button
                onClick={resetPosition}
                onPointerDown={(e) => e.stopPropagation()}
                className="p-1.5 rounded-lg hover:bg-white/20 transition"
                title="Reset position"
                type="button"
              >
                🎯
              </button>
              <button
                onClick={toggleTheme}
                onPointerDown={(e) => e.stopPropagation()}
                className="p-1.5 rounded-lg hover:bg-white/20 transition"
                title="Toggle theme"
                type="button"
              >
                {isDark ? "☀️" : "🌙"}
              </button>
              <button
                onClick={() => setIsOpen(false)}
                onPointerDown={(e) => e.stopPropagation()}
                className="p-1.5 rounded-lg hover:bg-white/20 transition"
                type="button"
                aria-label="Close chat"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
          </div>

          {/* Messages */}
          <div ref={scrollRef} className="flex-1 overflow-y-auto px-3 py-3 space-y-3">
            {messages.map((m) => (
              <div key={m.id}>
                {m.role === "bot" ? (
                  <div className="flex items-start gap-2">
                    <div
                      className="w-7 h-7 rounded-full flex items-center justify-center shrink-0 text-white"
                      style={{ backgroundColor: brandColor }}
                    >
                      <Bot className="w-4 h-4" />
                    </div>
                    <div className={`rounded-2xl rounded-tl-sm px-3 py-2 text-xs max-w-[85%] ${bubbleBot}`}>
                      {m.text && <p className="whitespace-pre-line leading-relaxed">{m.text}</p>}
                      {m.answer && (
                        <div className="space-y-2">
                          <p className="whitespace-pre-line leading-relaxed">{m.answer.text}</p>

                          {m.answer.doctors && m.answer.doctors.length > 0 && (
                            <div className="space-y-2 mt-1">
                              {m.answer.doctors.slice(0, 6).map((d) => (
                                <div
                                  key={d.id}
                                  className={`rounded-xl border p-2.5 ${
                                    isDark ? "border-slate-700 bg-slate-900/60" : "border-slate-200 bg-white"
                                  }`}
                                >
                                  <div className="flex items-center gap-2">
                                    <div
                                      className="w-8 h-8 rounded-full flex items-center justify-center text-white shrink-0"
                                      style={{ backgroundColor: brandColor }}
                                    >
                                      <UserIcon className="w-4 h-4" />
                                    </div>
                                    <div className="min-w-0">
                                      <div className="font-bold text-xs truncate">{d.name}</div>
                                      <div className="text-[11px] opacity-80 truncate">
                                        {d.specialization}
                                        {d.qualifications ? ` • ${d.qualifications}` : ""}
                                      </div>
                                    </div>
                                  </div>
                                  <div className="mt-1.5 text-[11px] space-y-0.5 opacity-90">
                                    <div>
                                      🗓 {d.visiting_days} • {d.visiting_hours}
                                    </div>
                                    {d.chamber_location && <div>📍 {d.chamber_location}</div>}
                                    <div className="font-semibold">
                                      💰 ৳{d.consultation_fee_bdt.toFixed(0)} / follow-up ৳
                                      {d.follow_up_fee_bdt.toFixed(0)}
                                    </div>
                                  </div>
                                  <Link
                                    href={`/dashboard/appointments/book?doctor_id=${d.id}`}
                                    className="mt-2 inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-semibold text-white"
                                    style={{ backgroundColor: brandColor }}
                                  >
                                    <Calendar className="w-3 h-3" /> Book Appointment
                                  </Link>
                                </div>
                              ))}
                            </div>
                          )}

                          {m.answer.tests && m.answer.tests.length > 0 && (
                            <div className="mt-1 space-y-1.5">
                              {m.answer.tests.slice(0, 10).map((t) => (
                                <div
                                  key={t.id}
                                  className={`rounded-lg border px-2.5 py-1.5 text-[11px] ${
                                    isDark ? "border-slate-700 bg-slate-900/60" : "border-slate-200 bg-white"
                                  }`}
                                >
                                  <div className="font-semibold">
                                    {t.test_name}{" "}
                                    <span className="opacity-70">({t.test_code})</span>
                                  </div>
                                  <div className="opacity-80">
                                    {t.category} • ৳{t.price_bdt.toFixed(0)}
                                    {t.report_delivery_time ? ` • ${t.report_delivery_time}` : ""}
                                  </div>
                                </div>
                              ))}
                            </div>
                          )}

                          {m.answer.units && m.answer.units.length > 0 && (
                            <div className="mt-1 flex flex-wrap gap-1.5">
                              {m.answer.units.slice(0, 8).map((u) => (
                                <span
                                  key={u.id}
                                  className={`px-2 py-0.5 rounded-full text-[10px] font-semibold border ${
                                    isDark ? "border-slate-700 bg-slate-900/60" : "border-slate-200 bg-white"
                                  }`}
                                >
                                  {u.category}: {u.status} • ৳{u.daily_price_bdt.toFixed(0)}/day
                                </span>
                              ))}
                            </div>
                          )}

                          {m.answer.suggestions && m.answer.suggestions.length > 0 && (
                            <div className="flex flex-wrap gap-1.5 mt-1.5">
                              {m.answer.suggestions.map((s) => (
                                <button
                                  key={s}
                                  type="button"
                                  onClick={() => sendMessage(s)}
                                  className="px-2 py-1 rounded-full text-[10px] font-semibold border border-dashed hover:opacity-80 transition"
                                  style={{ borderColor: brandColor, color: brandColor }}
                                >
                                  {s}
                                </button>
                              ))}
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  </div>
                ) : (
                  <div className="flex justify-end">
                    <div
                      className={`rounded-2xl rounded-tr-sm px-3 py-2 text-xs max-w-[85%] ${bubbleUser}`}
                      style={{ backgroundColor: brandColor }}
                    >
                      {m.text}
                    </div>
                  </div>
                )}
              </div>
            ))}

            {isLoading && (
              <div className="flex items-start gap-2">
                <div
                  className="w-7 h-7 rounded-full flex items-center justify-center shrink-0 text-white"
                  style={{ backgroundColor: brandColor }}
                >
                  <Bot className="w-4 h-4" />
                </div>
                <div className={`rounded-2xl px-3 py-2 text-xs ${bubbleBot}`}>
                  <span className="inline-flex gap-1">
                    <span className="animate-bounce">•</span>
                    <span className="animate-bounce [animation-delay:120ms]">•</span>
                    <span className="animate-bounce [animation-delay:240ms]">•</span>
                  </span>
                </div>
              </div>
            )}
          </div>

          {/* Quick chips (only when conversation is short) */}
          {messages.length <= 1 && (
            <div className="px-3 pb-2 flex flex-wrap gap-1.5">
              {QUICK_CHIPS.map((c) => (
                <button
                  key={c.label}
                  type="button"
                  onClick={() => sendMessage(c.label)}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-semibold border transition hover:opacity-80"
                  style={{ borderColor: brandColor, color: brandColor }}
                >
                  <c.icon className="w-3 h-3" />
                  {c.label}
                </button>
              ))}
            </div>
          )}

          {/* Input */}
          <form onSubmit={onSubmit} className="border-t border-slate-200/40 p-2.5 flex items-center gap-2">
            <input
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Ask about doctors, fees, tests, beds..."
              className={`flex-1 px-3 py-2 rounded-xl text-xs border ${
                isDark
                  ? "bg-slate-800 border-slate-700 text-slate-100 placeholder-slate-500"
                  : "bg-slate-50 border-slate-200 text-slate-900 placeholder-slate-400"
              } focus:outline-none focus:ring-2`}
              style={{ boxShadow: "none" }}
            />
            <button
              type="submit"
              disabled={isLoading || !input.trim()}
              className="p-2 rounded-xl text-white disabled:opacity-50 transition"
              style={{ backgroundColor: brandColor }}
              aria-label="Send"
            >
              <Send className="w-4 h-4" />
            </button>
          </form>
        </div>
      )}

      {/* Floating button */}
      <button
        type="button"
        onPointerDown={onPointerDown("launcher")}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp("launcher")}
        className={`w-14 h-14 rounded-full text-white shadow-lg flex items-center justify-center hover:scale-105 active:scale-95 transition touch-none select-none ${
          isDragging ? "cursor-grabbing" : "cursor-grab"
        }`}
        style={{ backgroundColor: brandColor }}
        aria-label={isOpen ? "Close assistant" : "Open hospital assistant"}
      >
        {isOpen ? <X className="w-6 h-6" /> : <MessageCircle className="w-7 h-7" />}
      </button>
    </div>
  );
}