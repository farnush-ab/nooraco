import type { NextAuthOptions } from "next-auth";
import CredentialsProvider from "next-auth/providers/credentials";
import { dbConnect } from "@/lib/mongodb";
import { normalizePhone, toEnDigits } from "@/lib/phone";
import { getOtpLimits, logOtp, otpMatches } from "@/lib/otp";
import { isStaffRole, type UserRole } from "@/lib/roles";
import { ensureSeeded } from "@/lib/seed";
import { isPhoneBlocked } from "@/lib/blocklist";
import { User } from "@/models/User";
import { Otp } from "@/models/Otp";

export interface LoginUser {
  id: string;
  phone: string;
  name: string | null;
  role: UserRole;
}

/** بررسی کد ورود. موفق: کاربر (در صورت نبود، مشتری تازه ساخته می‌شود). ناموفق: null. */
export async function verifyOtpLogin(rawPhone: string, rawCode: string): Promise<LoginUser | null> {
  const phone = normalizePhone(rawPhone || "");
  const code = toEnDigits(String(rawCode || "")).replace(/\D/g, "");
  if (!phone || !/^\d{6}$/.test(code)) return null;

  await dbConnect();
  await ensureSeeded();
  if (await isPhoneBlocked(phone)) {
    await logOtp(phone, "blocked");
    return null;
  }

  const limits = await getOtpLimits();
  /* هر تلاش پیش از مقایسه، اتمی «برداشته» می‌شود؛ وگرنه درخواست‌های هم‌زمان همه
     attempts=0 را می‌خوانند و سقف ۵ حدس دور زده می‌شود (بازبینی نهایی، C1). */
  const otp = await Otp.findOneAndUpdate(
    { phone, expiresAt: { $gt: new Date() }, attempts: { $lt: limits.maxAttempts } },
    { $inc: { attempts: 1 } },
    { returnDocument: "after" }
  );
  if (!otp) {
    const current = await Otp.findOne({ phone }).lean();
    /* کدِ منقضی پاک نمی‌شود: پنجره‌ی ساعتیِ ارسال (windowStart/sendCount) روی همین
       سند است و پاک‌کردنش سقف ۵ پیامک در ساعت را صفر می‌کرد (بازبینی نهایی، I2). */
    if (current) await logOtp(phone, current.expiresAt.getTime() <= Date.now() ? "expired" : "blocked", current.attempts);
    return null;
  }
  if (!otpMatches(phone, code, otp.codeHash)) {
    await logOtp(phone, otp.attempts >= limits.maxAttempts ? "blocked" : "fail", otp.attempts);
    return null;
  }
  /* مصرف یک‌باره‌ی کد: فقط یکی از درخواست‌های هم‌زمانِ درست برنده است */
  const consumed = await Otp.deleteOne({ _id: otp._id, codeHash: otp.codeHash });
  if (consumed.deletedCount !== 1) return null;
  await logOtp(phone, "ok", otp.attempts);

  const user = await User.findOneAndUpdate(
    { phone },
    { $set: { lastLoginAt: new Date() }, $setOnInsert: { phone, name: "", role: "customer", blocked: false, staffActive: true } },
    { upsert: true, returnDocument: "after", setDefaultsOnInsert: true }
  );
  if (!user || user.blocked) return null;

  return { id: String(user._id), phone: user.phone, name: user.name || null, role: user.role };
}

export const authOptions: NextAuthOptions = {
  secret: process.env.NEXTAUTH_SECRET,
  session: { strategy: "jwt", maxAge: 30 * 24 * 60 * 60 },
  pages: { signIn: "/login" },
  providers: [
    CredentialsProvider({
      id: "phone-otp",
      name: "ورود با موبایل",
      credentials: {
        phone: { label: "موبایل", type: "text" },
        code: { label: "کد تایید", type: "text" },
      },
      async authorize(credentials) {
        return verifyOtpLogin(credentials?.phone || "", credentials?.code || "");
      },
    }),
  ],
  callbacks: {
    async jwt({ token, user, trigger, session }) {
      if (user) {
        token.id = user.id;
        token.phone = user.phone;
        token.name = user.name;
        token.role = user.role && isStaffRole(user.role) ? user.role : "customer";
      }
      if (trigger === "update" && session && typeof session.name === "string") {
        token.name = session.name;
      }
      return token;
    },
    async session({ session, token }) {
      session.user = { id: token.id, phone: token.phone, name: token.name, role: token.role };
      return session;
    },
  },
};
