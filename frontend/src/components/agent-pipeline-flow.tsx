"use client";

import React, { useMemo } from "react";
import {
  ReactFlow,
  Background,
  type Node,
  type Edge,
} from "@xyflow/react";
import "@xyflow/react/dist/style.css";
import type { AgentStepLog } from "@/lib/api";

const PIPELINE_AGENTS = [
  { id: "extractor", code: "01", label: "Extractor", role: "Metadatos y moneda" },
  { id: "researcher", code: "02", label: "Investigador", role: "Audiencia y nicho" },
  { id: "analyst", code: "03", label: "Analista", role: "Valor y objeciones" },
  { id: "copywriter", code: "04", label: "Copywriter", role: "Titulares y FAQs" },
  { id: "designer", code: "05", label: "Diseñador", role: "Estructura modular" },
  { id: "validator", code: "06", label: "Validador", role: "Auditoría final" },
];

interface Props {
  currentAgent?: string | null;
  status: string;
  stepsLog: AgentStepLog[];
}

export function AgentPipelineFlow({ currentAgent, status, stepsLog }: Props) {
  const completedIds = useMemo(
    () => new Set(stepsLog.map((s) => s.agent)),
    [stepsLog]
  );

  const nodes: Node[] = useMemo(
    () =>
      PIPELINE_AGENTS.map((ag, idx) => {
        const isDone = completedIds.has(ag.id) || status === "completed";
        const isRunning = status === "running" && currentAgent === ag.id && !isDone;
        const col = idx % 3;
        const row = Math.floor(idx / 3);

        return {
          id: ag.id,
          position: { x: col * 240 + 20, y: row * 102 + 18 },
          draggable: false,
          selectable: false,
          data: {
            label: (
              <div className="text-left font-sans">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5">
                    <span
                      className={`font-mono text-[10px] ${
                        isRunning ? "text-zinc-300" : "text-zinc-400"
                      }`}
                    >
                      {ag.code}
                    </span>
                    <span className="text-xs font-semibold">{ag.label}</span>
                  </div>
                  <span
                    className={`inline-block h-2 w-2 rounded-full ${
                      isDone
                        ? "bg-emerald-500"
                        : isRunning
                        ? "bg-white animate-pulse"
                        : "bg-zinc-200"
                    }`}
                  />
                </div>
                <div
                  className={`mt-1 text-[11px] ${
                    isRunning ? "text-zinc-300" : "text-zinc-500"
                  }`}
                >
                  {ag.role}
                </div>
              </div>
            ),
          },
          style: {
            width: 204,
            borderRadius: 12,
            padding: "9px 12px",
            border: isRunning
              ? "1px solid #09090b"
              : isDone
              ? "1px solid #d4d4d8"
              : "1px solid #e4e4e7",
            background: isRunning ? "#09090b" : "#ffffff",
            color: isRunning ? "#ffffff" : "#09090b",
            boxShadow: "0 1px 2px rgba(0,0,0,0.03)",
          },
        };
      }),
    [completedIds, currentAgent, status]
  );

  const edges: Edge[] = useMemo(
    () =>
      PIPELINE_AGENTS.slice(0, -1).map((ag, idx) => {
        const nextAg = PIPELINE_AGENTS[idx + 1];
        const active =
          status === "running" || completedIds.has(nextAg.id) || status === "completed";
        return {
          id: `${ag.id}-${nextAg.id}`,
          source: ag.id,
          target: nextAg.id,
          animated: status === "running",
          style: {
            stroke: active ? "#18181b" : "#e4e4e7",
            strokeWidth: 1.5,
          },
        };
      }),
    [completedIds, status]
  );

  return (
    <div className="h-56 w-full overflow-hidden rounded-xl border border-zinc-200/80 bg-zinc-50/50">
      <ReactFlow
        nodes={nodes}
        edges={edges}
        fitView
        nodesDraggable={false}
        nodesConnectable={false}
        elementsSelectable={false}
        panOnDrag={false}
        zoomOnScroll={false}
        proOptions={{ hideAttribution: true }}
      >
        <Background gap={20} size={1} color="#e4e4e7" />
      </ReactFlow>
    </div>
  );
}
