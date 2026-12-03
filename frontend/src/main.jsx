// Entry point of the React app: one page per address, all served by FastAPI.
import React from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter, Route, Routes } from "react-router-dom";
import Lobby from "./pages/Lobby.jsx";
import Login from "./pages/Login.jsx";
import History from "./pages/History.jsx";
import Game from "./pages/Game.jsx";
import { Toaster } from "./components/common.jsx";
import "./app.css";

createRoot(document.getElementById("root")).render(
  <React.StrictMode>
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<Lobby />} />
        <Route path="/login" element={<Login />} />
        <Route path="/history" element={<History />} />
        <Route path="/game/:id" element={<Game />} />
      </Routes>
      <Toaster />
    </BrowserRouter>
  </React.StrictMode>
);
