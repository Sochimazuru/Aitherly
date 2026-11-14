"use client";
import { Button } from "@/components/ui/client";
import { replayTour } from "./product-tour";

export function ReplayTourButton() {
  return <Button variant="secondary" size="sm" onClick={() => replayTour()} data-testid="settings-replay-tour">Replay product tour</Button>;
}
