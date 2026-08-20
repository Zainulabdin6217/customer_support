import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import Auth from "./Auth";
import BankApp from "./BankApp";
import "./bank.css";
import "./operations.css";
import "./staff.css";
import "./responses.css";
import "./confirmation.css";

const authRoutes = [
  "/",
  "/login",
  "/register",
  "/forgot-password",
  "/reset-password",
];
createRoot(document.getElementById("root")!).render(
  <StrictMode>
    {authRoutes.includes(location.pathname) ? <Auth /> : <BankApp />}
  </StrictMode>,
);
