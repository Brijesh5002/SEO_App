import NextAuth from "next-auth";
import { authOptions } from "@/lib/social/auth";

const handler = NextAuth(authOptions);
export { handler as GET, handler as POST };
