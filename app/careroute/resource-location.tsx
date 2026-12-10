"use client";

import { createContext, useContext, useState, type ReactNode } from "react";
import type { SearchCoordinates } from "../../src/lib/nearby-healthcare.ts";

const ResourceLocation = createContext<{
  zip?: string;
  setZip: (zip?: string) => void;
  coordinates?: SearchCoordinates;
  setCoordinates: (coordinates?: SearchCoordinates) => void;
} | null>(null);

export function ResourceLocationProvider({ children }: { children: ReactNode }) {
  const [zip, setZip] = useState<string>();
  const [coordinates, setCoordinates] = useState<SearchCoordinates>();
  return <ResourceLocation.Provider value={{ zip, setZip, coordinates, setCoordinates }}>{children}</ResourceLocation.Provider>;
}

export function useResourceLocation() {
  return useContext(ResourceLocation);
}
