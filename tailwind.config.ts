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
          /* میانه‌ها و سطح‌ها گرم (استخوانی)، سرمه‌ای‌ها برای متن و لوگو */
          500: "#8a7f72",
          300: "#cbbfae",
          100: "#f2ede4",
          50:  "#faf7f2",
        },
        /* قرمز قیچی‌های PIN: فقط برای خرید و تأکید */
        accent: {
          DEFAULT: "#b3262d",
          600: "#921e24",
          50: "#f7e7e3",
        },
        line: "rgba(70,52,35,0.13)",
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
