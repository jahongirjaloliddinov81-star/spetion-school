"use client";
import { startTransition, type FormEvent } from "react";

/**
 * Submit handler that runs a form action WITHOUT React's automatic form reset.
 * (React 19 clears <form action={…}> fields after every action — also after an error,
 * which would throw away what the person typed.) Clear the form yourself on success.
 * The clicked button's name/value is included, like a normal form submission.
 */
export function submitKeepingInput(dispatch: (data: FormData) => void) {
  return (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const submitter = (e.nativeEvent as SubmitEvent).submitter as HTMLElement | null;
    const data = new FormData(e.currentTarget, submitter);
    startTransition(() => dispatch(data));
  };
}
