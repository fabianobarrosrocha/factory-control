"use server";

import { z } from "zod";
import { signIn } from "@/auth";
import { AuthError } from "next-auth";
import { signInFormSchema } from "@/schemas/FormSchemas";

export const login = async (values: z.infer<typeof signInFormSchema>) => {
  const validateFields = signInFormSchema.safeParse(values);
  if (!validateFields.success) {
    return { error: "Invalid fields" };
  }
  const { email, password } = validateFields.data;
  try {
    // redirect: false — o client faz um full page load após o sucesso,
    // para o SessionProvider remontar já com a sessão nova.
    await signIn("credentials", {
      email,
      password,
      redirect: false
    });
    return { success: true };
  } catch (err) {
    if (err instanceof AuthError) {
      switch (err.type) {
        case "CredentialsSignin":
          return { error: "Credenciais inválidas." };
        default:
          return { error: "Alguma coisa aconteceu de errado." };
      }
    }

    throw err;
  }
};
