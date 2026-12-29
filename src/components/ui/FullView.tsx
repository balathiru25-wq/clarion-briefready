"use client";
import { Maximize2 } from "lucide-react";
import { setUi, useUi } from "@/lib/store/ui";
import { Button } from "./Button";

/** Hides the navigation so only the work is on screen. */
export function FullView() {
  return useUi().wide ? null : <Button variant="ghost" onClick={() => setUi({ wide: true })}><Maximize2 className="size-4" /> Full view</Button>;
}
