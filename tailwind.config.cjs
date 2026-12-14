// Design system do Ponto 88 Smash: tokens de cor, tipografia e breakpoints.
// Gera css/app.css com:  npm run css   (só necessário quando mudar classes; o site usa o arquivo pronto)
module.exports = {
  content: ["./*.html", "./js/**/*.js"],
  theme: {
    extend: {
      colors: {
        // marca (logo): marrom e creme
        marca: { DEFAULT: "#904113", escuro: "#6E310E", claro: "#B4602D", 50: "#FBF3EC", 100: "#F5E2D0", 200: "#EBC6A6" },
        creme: { DEFAULT: "#FFDBB4", claro: "#FFF7EE", escuro: "#F2C08A" },
        // fundo da aplicação (neutro quente)
        fundo: "#F6F3EF",
      },
      fontFamily: {
        sans: ["Inter", "system-ui", "-apple-system", "Segoe UI", "Roboto", "sans-serif"],
        titulo: ['"Bebas Neue"', "Impact", "sans-serif"],
      },
      boxShadow: {
        cartao: "0 1px 2px rgba(28,25,23,.06), 0 1px 3px rgba(28,25,23,.04)",
        elevado: "0 10px 30px -10px rgba(28,25,23,.25)",
      },
      screens: { xs: "400px" },
    },
  },
  plugins: [],
};
