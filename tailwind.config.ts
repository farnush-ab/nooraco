import type { Config } from "tailwindcss";

const config: Config = {
  content: [
    "./app/**/*.{js,ts,jsx,tsx,mdx}",
    "./components/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      colors: {
        ink: {
          950: "#050e1a",
          900: "#102b42",
          800: "#17476b",
          700: "#3a6a8a",
          500: "#6f8fa3",
          300: "#aebcc5",
          /* پس‌زمینه و سطح‌ها استخوانی ملایم؛ بقیه‌ی پالت همان سرمه‌ای */
          100: "#f2ede4",
          50:  "#faf7f2",
        },
        /* زرشکی: فقط تأکیدهای کوچک (واژه‌ی تیتر، شماره‌ی بخش، برچسب کالا)؛ نه دکمه، نه سطح */
        wine: "#7b1e2e",
        line: "rgba(16,43,66,0.10)",
      },
      fontFamily: {
        sans: ["var(--font-fa)", "system-ui", "sans-serif"],
        serif: ["var(--font-serif)", "Georgia", "serif"],
        display: ["var(--font-serif)", "var(--font-fa)", "serif"],
      },
      letterSpacing: {
        widest2: "0.06em", /* فاصله‌ی زیاد حروف، اتصال فارسی را می‌شکند */
      },
      animation: {
        marquee: "marquee 60s linear infinite",
        floaty: "floaty 8s ease-in-out infinite",
      },
      keyframes: {
        marquee: {
          "0%": { transform: "translateX(0)" },
          "100%": { transform: "translateX(-50%)" },
        },
        floaty: {
          "0%,100%": { transform: "translate3d(0,0,0)" },
          "50%": { transform: "translate3d(0,-14px,0)" },
        },
      },
    },
  },
  plugins: [],
};

export default config;
