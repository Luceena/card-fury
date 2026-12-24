import { useCallback, useEffect, useState } from "react";
import { refusalText } from "./labels.ts";

/** Envia pedidos ao servidor e mostra por alguns segundos o motivo de uma recusa. */
export function useRequest() {
  const [refusal, setRefusal] = useState<{ text: string } | null>(null);

  useEffect(() => {
    if (!refusal) return;
    const timer = setTimeout(() => setRefusal(null), 4000);
    return () => clearTimeout(timer);
  }, [refusal]);

  const attempt = useCallback(async (request: Promise<unknown>) => {
    setRefusal(null);
    try {
      await request;
    } catch (error) {
      setRefusal({ text: refusalText(error) });
    }
  }, []);

  return { attempt, refusal: refusal?.text ?? "", refuse: (text: string) => setRefusal({ text }) };
}
