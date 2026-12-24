import { QueryClientProvider } from "@tanstack/react-query";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter } from "react-router";
import { createQueryClient } from "./api/queries.ts";
import { App } from "./App.tsx";
import { ReviewProvider } from "./review/ReviewProvider.tsx";
import "./styles.css";

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <QueryClientProvider client={createQueryClient()}>
      <ReviewProvider>
        <BrowserRouter>
          <App />
        </BrowserRouter>
      </ReviewProvider>
    </QueryClientProvider>
  </StrictMode>,
);
