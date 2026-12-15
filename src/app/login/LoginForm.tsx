"use client";

import { useActionState } from "react";
import { Button, Input } from "@/components/ui";
import { loginAction, type LoginState } from "./actions";

const initialState: LoginState = { error: null };

export function LoginForm() {
  const [state, action, pending] = useActionState(loginAction, initialState);

  return (
    <form action={action} className="flex flex-col gap-4">
      {state.error && (
        <div
          role="alert"
          className="rounded-[var(--radius-sm)] border border-wine/40 bg-wine/10 px-3.5 py-2.5 text-sm text-wine font-medium"
        >
          {state.error}
        </div>
      )}

      <Input
        label="E-mail"
        name="email"
        type="email"
        autoComplete="email"
        placeholder="admin@talentosbronze.com.br"
        required
      />

      <Input
        label="Senha"
        name="password"
        type="password"
        autoComplete="current-password"
        placeholder="Sua senha de acesso"
        required
      />

      <Button
        type="submit"
        variant="primary"
        size="lg"
        fullWidth
        disabled={pending}
        className="mt-2"
      >
        {pending ? "Entrando..." : "Entrar no painel"}
      </Button>
    </form>
  );
}
