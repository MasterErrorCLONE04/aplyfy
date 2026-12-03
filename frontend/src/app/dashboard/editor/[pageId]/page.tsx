"use client";

import React from "react";
import { useParams } from "next/navigation";
import { StudioWorkspace } from "@/components/studio-workspace";

export default function EditorStudioPage() {
  const params = useParams<{ pageId: string }>();
  return <StudioWorkspace initialPageId={params.pageId} />;
}
