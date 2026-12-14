// Cores da marca 88 Smash para o Tailwind (CDN). Carregar logo depois do script do Tailwind.
tailwind.config = {
  theme: {
    extend: {
      colors: {
        marca: { DEFAULT: "#904113", escuro: "#6E310E", claro: "#B4602D" }, // marrom do logo
        creme: { DEFAULT: "#FFDBB4", claro: "#FFF3E6", escuro: "#F2C08A" }, // creme do logo
      },
      fontFamily: { titulo: ['"Bebas Neue"', "Impact", "sans-serif"] },
    },
  },
};
