import type { Config } from "tailwindcss";

export default {
  content: ["./index.html", "./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        vault: {
          black: "#33231e",
          cream: "#fff7e8",
          panel: "#fffdf7",
          panel2: "#fff2dc",
          amber: "#ffd84d",
          coral: "#ff7f6a",
          teal: "#23c7c1",
          text: "#33231e",
          muted: "#8a7666",
          border: "rgba(70,50,30,0.12)",
          wine: "#b35f7b"
        },
      },
      fontFamily: {
        display: ["Rubik", "ui-sans-serif", "system-ui"],
        body: ["Rubik", "ui-sans-serif", "system-ui"],
      },
      boxShadow: {
        glow: "0 18px 60px rgba(35, 199, 193, 0.18)",
      },
      keyframes: {
        cardIn: {
          "0%": { opacity: "0", transform: "translateY(14px)" },
          "100%": { opacity: "1", transform: "translateY(0)" },
        },
        shimmer: {
          "0%": { backgroundPosition: "-200% 0" },
          "100%": { backgroundPosition: "200% 0" },
        },
      },
      animation: {
        cardIn: "cardIn 420ms ease both",
        shimmer: "shimmer 1.6s linear infinite",
      },
    },
  },
  plugins: [],
} satisfies Config;
