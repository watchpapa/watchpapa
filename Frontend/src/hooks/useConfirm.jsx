import { useCallback, useState } from "react";
import ConfirmDialog from "../components/ui/ConfirmDialog.jsx";

// The in-app yes or no. Render `dialog` somewhere; `await ask({ title, message,
// confirmLabel })` is then true only when the confirming button was chosen.
export function useConfirm() {
  const [question, setQuestion] = useState(null);
  const ask = useCallback((asked) => new Promise((answer) => setQuestion({ ...asked, answer })), []);

  const settle = (isConfirmed) => {
    question.answer(isConfirmed);
    setQuestion(null);
  };
  const dialog = question && <ConfirmDialog cancelLabel="Cancel" {...question} onConfirm={() => settle(true)} onCancel={() => settle(false)} />;
  return [ask, dialog];
}
