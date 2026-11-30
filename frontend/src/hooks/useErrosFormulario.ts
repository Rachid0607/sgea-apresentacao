import { useEffect, useRef, useState, type FormEvent } from "react";
import { ApiError } from "../services/api";

export type ErrosFormulario = Record<string, string>;

// ------------------------------------------------------------
// Hook: erros formulário
// ------------------------------------------------------------
// Hook
export function useErrosFormulario() {
  const [erros, setErros] = useState<ErrosFormulario>({});
  const [tentativa, setTentativa] = useState(0);
  const formRef = useRef<HTMLFormElement>(null);

  useEffect(() => {
    if (tentativa === 0) return;
    formRef.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus();
  }, [tentativa]);

  // Consulta
  function mostrar(novos: ErrosFormulario): boolean {
    setErros(novos);
    const temErro = Object.keys(novos).length > 0;
    if (temErro) setTentativa((t) => t + 1);
    return temErro;
  }

  // Consulta
  function mostrarErroDaApi(erro: unknown, nomeDoCampo: (campo: string) => string = (c) => c): boolean {
    if (!(erro instanceof ApiError) || !erro.errors?.length) return false;
    const novos: ErrosFormulario = {};
    for (const item of erro.errors) {
      const campo = nomeDoCampo(item.campo);
      if (!novos[campo]) novos[campo] = item.mensagem;
    }
    return mostrar(novos);
  }

  // Exclusão
  function limpar(campo?: string) {
    setErros((atuais) => {
      if (!campo) return {};
      if (!(campo in atuais)) return atuais;
      const copia = { ...atuais };
      delete copia[campo];
      return copia;
    });
  }

  // Exclusão
  function limparAoEditar(evento: FormEvent<HTMLFormElement>) {
    const alvo = evento.target as HTMLInputElement;
    if (alvo.name) limpar(alvo.name);
  }

  return { erros, formRef, mostrar, mostrarErroDaApi, limpar, limparAoEditar };
}
