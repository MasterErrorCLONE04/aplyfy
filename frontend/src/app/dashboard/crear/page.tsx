"use client";

import React, { Suspense } from "react";
import { useSearchParams } from "next/navigation";
import { StudioWorkspace } from "@/components/studio-workspace";

function CreateStudioInner() {
  const searchParams = useSearchParams();
  const jobId = searchParams.get("jobId") || undefined;
  return <StudioWorkspace initialJobId={jobId} />;
}

export default function CreateWithAIStudioPage() {
  return (
    <Suspense fallback={<div className="h-screen w-full bg-[#F7F6F3]" />}>
      <CreateStudioInner />
    </Suspense>
  );
}
