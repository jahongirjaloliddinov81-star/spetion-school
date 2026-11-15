import type { ReactElement } from "react";
import { render } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import en from "../../messages/en.json";

/** Renders a component with the real English messages, like the app does. */
export function renderWithIntl(ui: ReactElement) {
  return render(<NextIntlClientProvider locale="en" messages={en} timeZone="Asia/Tashkent">{ui}</NextIntlClientProvider>);
}
