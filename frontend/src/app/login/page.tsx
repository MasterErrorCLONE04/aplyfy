"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowRight, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { apiFetch, type User } from "@/lib/api";
import { useAuth } from "@/lib/auth-context";
import { AplyfyLogo } from "@/components/aplyfy-logo";
import { AuthBrandPanel } from "@/components/auth-brand-panel";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export default function LoginPage() {
  const router = useRouter();
  const { loginWithToken } = useAuth();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const res = await apiFetch<{ access_token: string; user: User }>(
        "/auth/login",
        {
          method: "POST",
          body: JSON.stringify({ email, password }),
        },
        false
      );
      loginWithToken(res.access_token, res.user);
      toast.success(`Bienvenido, ${res.user.full_name}`);
      router.push("/dashboard");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Error al iniciar sesión");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="grid min-h-screen bg-[#FAF9F7] bg-[radial-gradient(#e4e4e2_1px,transparent_1px)] [background-size:20px_20px] lg:grid-cols-12">
      {/* Left Dynamic Editorial Brand Panel */}
      <AuthBrandPanel mode="login" />

      {/* Right Minimalist Form */}
      <div className="flex items-center justify-center px-6 py-12 lg:col-span-7">
        <div className="w-full max-w-sm space-y-8">
          <div className="space-y-2">
            <Link href="/" className="mb-6 inline-flex items-center gap-2 lg:hidden">
              <AplyfyLogo className="h-5 w-auto text-zinc-950" />
              <span className="font-bold text-zinc-950">Aplyfy</span>
            </Link>
            <h1 className="text-2xl font-bold tracking-tight text-zinc-950">Iniciar sesión</h1>
            <p className="text-sm text-zinc-500">
              Ingresa tus credenciales para acceder a tu panel comercial.
            </p>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="email" className="text-xs font-medium text-zinc-700">
                Correo electrónico
              </Label>
              <Input
                id="email"
                type="email"
                required
                className="h-10 rounded-xl border-zinc-200 bg-zinc-50/50 focus:bg-white"
                placeholder="nombre@tutienda.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="password" className="text-xs font-medium text-zinc-700">
                Contraseña
              </Label>
              <Input
                id="password"
                type="password"
                required
                className="h-10 rounded-xl border-zinc-200 bg-zinc-50/50 focus:bg-white"
                placeholder="••••••••"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
              />
            </div>

            <Button
              type="submit"
              disabled={submitting}
              className="mt-2 h-10 w-full rounded-xl bg-zinc-950 text-sm font-semibold text-white hover:bg-zinc-800"
            >
              {submitting ? (
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              ) : (
                <>
                  Continuar al panel
                  <ArrowRight className="ml-1.5 h-4 w-4" />
                </>
              )}
            </Button>
          </form>

          <p className="text-center text-xs text-zinc-500">
            ¿Aún no tienes cuenta?{" "}
            <Link href="/registro" className="font-semibold text-zinc-950 underline underline-offset-4">
              Crear cuenta gratis
            </Link>
          </p>
        </div>
      </div>
    </div>
  );
}
