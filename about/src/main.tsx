import "./page.css";
import { hydrateRoot } from "react-dom/client";
import { App } from "./App";
import { startFilm, startShow, stopShow } from "./show";

// The page is already there as plain text. The show only starts when everything it needs works.
startShow();
hydrateRoot(document.getElementById("page")!, <App />, { onUncaughtError: (error) => { stopShow(); console.error(error); } });
const quiet = () => ("requestIdleCallback" in window ? requestIdleCallback(startFilm, { timeout: 1500 }) : setTimeout(startFilm, 300));
if (document.readyState === "complete") quiet();
else addEventListener("load", quiet);
