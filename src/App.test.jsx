import { describe, expect, test, vi, beforeEach } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import App from "./App.jsx";

const GAMES = [
  { id: "echo-realm", title: "Echo Realm", genre: "RPG", year: 2024 },
  { id: "neon-drift", title: "Neon Drift", genre: "Shooter", year: 2023 },
  { id: "block-logic", title: "Block Logic", genre: "Puzzle", year: 2025 },
  { id: "ashen-vale", title: "Ashen Vale", genre: "RPG", year: 2022 },
  { id: "orbit-strike", title: "Orbit Strike", genre: "Shooter", year: 2025 },
  { id: "mirror-grove", title: "Mirror Grove", genre: "Puzzle", year: 2021 },
];

function jsonResponse(body, status = 200) {
  return {
    ok: status >= 200 && status < 300,
    status,
    json: async () => body,
  };
}

function setupFetch(overrides = {}) {
  const fetchMock = vi.fn(async (url, options = {}) => {
    const method = options.method || "GET";
    if (overrides[method]) return overrides[method](url, options);
    if (method === "GET") return jsonResponse(GAMES);
    if (method === "POST") {
      const body = JSON.parse(options.body);
      return jsonResponse({ id: "nuevo", ...body }, 201);
    }
    if (method === "DELETE") {
      return { ok: true, status: 204, json: async () => ({}) };
    }
    return jsonResponse({}, 404);
  });
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

describe("games-web", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  test("muestra los juegos que devuelve la API", async () => {
    setupFetch();
    render(<App />);

    expect(screen.getByText("Cargando catálogo...")).toBeInTheDocument();
    expect(await screen.findByText("Echo Realm")).toBeInTheDocument();
    expect(screen.getByText("6 juegos")).toBeInTheDocument();
    expect(screen.getAllByRole("heading", { level: 2 })).toHaveLength(6);
  });

  test("filtra por género", async () => {
    setupFetch();
    const user = userEvent.setup();
    render(<App />);

    await screen.findByText("Echo Realm");
    await user.click(screen.getByRole("button", { name: "RPG" }));

    expect(screen.getByText("2 de 6")).toBeInTheDocument();
    expect(screen.getByText("Echo Realm")).toBeInTheDocument();
    expect(screen.getByText("Ashen Vale")).toBeInTheDocument();
    expect(screen.queryByText("Neon Drift")).not.toBeInTheDocument();
  });

  test("agrega un juego desde el formulario", async () => {
    setupFetch();
    const user = userEvent.setup();
    render(<App />);

    await screen.findByText("Echo Realm");
    await user.click(screen.getByRole("button", { name: "Agregar juego" }));
    await user.type(screen.getByLabelText("Título"), "Silent Cascade");
    await user.selectOptions(screen.getByLabelText("Género"), "Puzzle");
    await user.type(screen.getByLabelText("Año"), "2026");
    await user.click(screen.getByRole("button", { name: "Guardar juego" }));

    expect(await screen.findByText("Silent Cascade")).toBeInTheDocument();
    expect(screen.getByText("7 juegos")).toBeInTheDocument();
  });

  test("elimina un juego", async () => {
    setupFetch();
    const user = userEvent.setup();
    render(<App />);

    await screen.findByText("Echo Realm");
    await user.click(screen.getByRole("button", { name: "Eliminar Echo Realm" }));

    await waitFor(() => {
      expect(screen.queryByText("Echo Realm")).not.toBeInTheDocument();
    });
    expect(screen.getByText("5 juegos")).toBeInTheDocument();
  });

  test("muestra error y permite reintentar", async () => {
    let calls = 0;
    const fetchMock = vi.fn(async () => {
      calls += 1;
      if (calls === 1) return jsonResponse({ error: "caido" }, 500);
      return jsonResponse(GAMES);
    });
    vi.stubGlobal("fetch", fetchMock);
    const user = userEvent.setup();
    render(<App />);

    expect(await screen.findByText("No se pudo cargar el catálogo")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Reintentar" }));

    expect(await screen.findByText("Echo Realm")).toBeInTheDocument();
  });

  test("muestra error si falla el guardado", async () => {
    setupFetch({
      POST: async () => jsonResponse({ error: "No se pudo guardar" }, 400),
    });
    const user = userEvent.setup();
    render(<App />);

    await screen.findByText("Echo Realm");
    await user.click(screen.getByRole("button", { name: "Agregar juego" }));
    await user.type(screen.getByLabelText("Título"), "Juego repetido");
    await user.selectOptions(screen.getByLabelText("Género"), "RPG");
    await user.type(screen.getByLabelText("Año"), "2024");
    await user.click(screen.getByRole("button", { name: "Guardar juego" }));

    expect(await screen.findByText("No se pudo guardar")).toBeInTheDocument();
  });

  test("muestra el estado vacío al borrar todos los juegos", async () => {
    setupFetch();
    const user = userEvent.setup();
    render(<App />);

    await screen.findByText("Echo Realm");
    for (const game of GAMES) {
      await user.click(screen.getByRole("button", { name: `Eliminar ${game.title}` }));
    }

    expect(await screen.findByText("Tu biblioteca está vacía")).toBeInTheDocument();
  });
});
