"use client";

import React from "react";
import BillingPage from "@/app/dashboard/billing/page";
import HomeSampleCollectionsPanel from "@/components/lab/HomeSampleCollectionsPanel";

export default function ReceptionBillingPage() {
  return (
    <div className="space-y-6">
      <HomeSampleCollectionsPanel />
      <BillingPage />
    </div>
  );
}