// Datas no formato "AAAA-MM-DD" (funções puras). Usa meio-dia UTC para não sofrer com fuso.
export const diaSemana = (dia) => new Date(`${dia}T12:00:00Z`).getUTCDay(); // 0 = domingo ... 6 = sábado
export const somaDias = (dia, n) => {
  const d = new Date(`${dia}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
};
export const NOMES_DIAS = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"];
