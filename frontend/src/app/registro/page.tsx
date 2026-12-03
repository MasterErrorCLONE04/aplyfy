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

export default function RegisterPage() {
  const router = useRouter();
  const { loginWithToken } = useAuth();
  const [fullName, setFullName] = useState("");
  const [storeName, setStoreName] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const res = await apiFetch<{ access_token: string; user: User }>(
        "/auth/register",
        {
          method: "POST",
          body: JSON.stringify({
            full_name: fullName,
            store_name: storeName || undefined,
            phone: phone || undefined,
            email,
            password,
          }),
        },
        false
      );
      loginWithToken(res.access_token, res.user);
      toast.success("Cuenta y tienda configuradas correctamente");
      router.push("/dashboard");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "No se pudo crear la cuenta");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="grid min-h-screen bg-[#FAF9F7] bg-[radial-gradient(#e4e4e2_1px,transparent_1px)] [background-size:20px_20px] lg:grid-cols-12">
      {/* Left Dynamic Editorial Brand Panel */}
      <AuthBrandPanel mode="register" />

      {/* Right Form */}
      <div className="flex items-center justify-center px-6 py-12 lg:col-span-7">
        <div className="w-full max-w-sm space-y-7">
          <div className="space-y-1.5">
            <Link href="/" className="mb-6 inline-flex items-center gap-2 lg:hidden">
              <AplyfyLogo className="h-5 w-auto text-zinc-950" />
              <span className="font-bold text-zinc-950">Aplyfy</span>
            </Link>
            <h1 className="text-2xl font-bold tracking-tight text-zinc-950">Crear cuenta</h1>
            <p className="text-sm text-zinc-500">
              Configura tu perfil de vendedor y tu primera tienda.
            </p>
          </div>

          <form onSubmit={handleSubmit} className="space-y-3.5">
            <div className="space-y-1">
              <Label htmlFor="fullName" className="text-xs font-medium text-zinc-700">
                Nombre completo
              </Label>
              <Input
                id="fullName"
                required
                className="h-10 rounded-xl border-zinc-200 bg-zinc-50/50 focus:bg-white"
                placeholder="Ej. Laura Gómez"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
              />
            </div>

            <div className="space-y-1">
              <Label htmlFor="storeName" className="text-xs font-medium text-zinc-700">
                Nombre de tu tienda
              </Label>
              <Input
                id="storeName"
                required
                className="h-10 rounded-xl border-zinc-200 bg-zinc-50/50 focus:bg-white"
                placeholder="Ej. Estudio Nova"
                value={storeName}
                onChange={(e) => setStoreName(e.target.value)}
              />
            </div>

            <div className="space-y-1">
              <Label htmlFor="phone" className="text-xs font-medium text-zinc-700">
                WhatsApp comercial (con código de país)
              </Label>
              <Input
                id="phone"
                className="h-10 rounded-xl border-zinc-200 bg-zinc-50/50 focus:bg-white"
                placeholder="Ej. +573001234567"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
              />
            </div>

            <div className="space-y-1">
              <Label htmlFor="email" className="text-xs font-medium text-zinc-700">
                Correo electrónico
              </Label>
              <Input
                id="email"
                type="email"
                required
                className="h-10 rounded-xl border-zinc-200 bg-zinc-50/50 focus:bg-white"
                placeholder="tu@correo.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
            </div>

            <div className="space-y-1">
              <Label htmlFor="password" className="text-xs font-medium text-zinc-700">
                Contraseña (mín. 6 caracteres)
              </Label>
              <Input
                id="password"
                type="password"
                minLength={6}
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
                  Crear tienda y entrar
                  <ArrowRight className="ml-1.5 h-4 w-4" />
                </>
              )}
            </Button>
          </form>

          <p className="text-center text-xs text-zinc-500">
            ¿Ya tienes cuenta?{" "}
            <Link href="/login" className="font-semibold text-zinc-950 underline underline-offset-4">
              Iniciar sesión
            </Link>
          </p>
        </div>
      </div>
    </div>
  );
}
