import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { initialiserTransport } from "./api/client";
import { Racine } from "./app";
import "./styles.css";

// Le transport (HTTPS ou canal Kaman) est choisi avant le premier appel à l'API.
initialiserTransport().finally(() => {
  createRoot(document.getElementById("racine")!).render(
    <StrictMode>
      <Racine />
    </StrictMode>,
  );
});
