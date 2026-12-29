"use client";

import { Toaster as Sonner, ToasterProps } from "sonner";
import { usePaperTheme } from "@/components/providers/ThemeProvider";

const Toaster = ({ ...props }: ToasterProps) => {
  const { scheme } = usePaperTheme();

  return (
    <Sonner
      theme={scheme}
      position="bottom-right"
      toastOptions={{
        style: {
          background: "var(--bg)",
          color: "var(--ink)",
          border: "1px solid var(--line-strong)",
          borderRadius: "2px",
          fontFamily: "var(--font-mono)",
          fontSize: "11.5px",
          boxShadow: "0 8px 28px rgba(0, 0, 0, 0.14)",
        },
      }}
      {...props}
    />
  );
};

export { Toaster };
