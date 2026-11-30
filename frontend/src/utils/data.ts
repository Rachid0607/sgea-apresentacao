// ------------------------------------------------------------
// Datas
// ------------------------------------------------------------
// Conversão
export function isoParaInputLocal(iso: string): string {
  if (!iso) return "";
  const data = new Date(iso);
  if (Number.isNaN(data.getTime())) return "";
  // Formatação
  const doisDigitos = (n: number) => String(n).padStart(2, "0");
  return (
    `${data.getFullYear()}-${doisDigitos(data.getMonth() + 1)}-${doisDigitos(data.getDate())}` +
    `T${doisDigitos(data.getHours())}:${doisDigitos(data.getMinutes())}`
  );
}

// Conversão
export function inputLocalParaIso(valor: string): string {
  if (!valor) return "";
  return new Date(valor).toISOString();
}

// Conversão
export function chaveDoDia(data: Date | string): string {
  const d = typeof data === "string" ? new Date(data) : data;
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

// Datas
export function dataDaChave(chave: string): Date {
  const [ano, mes, dia] = chave.split("-").map(Number);
  return new Date(ano, mes - 1, dia);
}

// Datas
export function horaLocal(data: Date | string): string {
  return new Date(data).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });
}

// Consulta
export function eventoEncerrado(evento: { horario: string; cargaHoraria: number }, agora = Date.now()): boolean {
  return new Date(evento.horario).getTime() + evento.cargaHoraria * 3600 * 1000 <= agora;
}
