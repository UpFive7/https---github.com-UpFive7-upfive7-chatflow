import React from "react";

export default function Footer() {
  return (
    <footer className="bg-gray-900 text-gray-100 py-8 px-4 mt-12">
      <div className="max-w-6xl mx-auto flex flex-col md:flex-row justify-between items-center">
        <p className="text-sm">
          © {new Date().getFullYear()} UpFive7 CRM. Todos os direitos reservados.
        </p>
        <nav className="mt-4 md:mt-0 flex space-x-4">
          <a href="/privacy" className="hover:underline">Política de Privacidade</a>
          <a href="/terms" className="hover:underline">Termos de Uso</a>
          <a href="/contact" className="hover:underline">Contato</a>
        </nav>
      </div>
    </footer>
  );
}
