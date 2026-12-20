import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { MemoryRouter, Routes, Route } from "react-router-dom";
import Navbar from "../../src/components/Navbar";
import Footer from "../../src/components/Footer";
import GoodFirstIssuesPage from "../../src/pages/GoodFirstIssuesPage";

export function render(path, snapshot) {
  return renderToStaticMarkup(
    <MemoryRouter initialEntries={[path]}>
      <div className="min-h-screen flex flex-col bg-[#0F0F0F] text-[#F4F4F0]">
        <Navbar />
        <div className="flex-1">
          <Routes>
            <Route path="/good-first-issues/:slug?" element={<GoodFirstIssuesPage snapshot={snapshot} />} />
          </Routes>
        </div>
        <Footer />
      </div>
    </MemoryRouter>
  );
}
