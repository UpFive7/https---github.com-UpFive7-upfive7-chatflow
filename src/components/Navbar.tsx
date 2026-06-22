import { Link } from "@tanstack/react-router";

export default function Navbar() {
  return (
    <nav className="bg-white bg-opacity-80 backdrop-blur-sm shadow-md fixed top-0 left-0 right-0 z-50">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex items-center justify-between h-16">
          <div className="flex-shrink-0">
            <Link to="/home" className="text-2xl font-bold text-indigo-600">
              UpFive7 CRM
            </Link>
          </div>
          <div className="hidden md:block">
            <div className="ml-10 flex items-baseline space-x-4">
              <Link to="/home" className="text-gray-800 hover:text-indigo-600 px-3 py-2 rounded-md text-sm font-medium">
                Início
              </Link>
              <a href="#features" className="text-gray-800 hover:text-indigo-600 px-3 py-2 rounded-md text-sm font-medium">
                Funcionalidades
              </a>
              <a href="#pricing" className="text-gray-800 hover:text-indigo-600 px-3 py-2 rounded-md text-sm font-medium">
                Preços
              </a>
              <a href="#testimonials" className="text-gray-800 hover:text-indigo-600 px-3 py-2 rounded-md text-sm font-medium">
                Depoimentos
              </a>
              <a href="#faq" className="text-gray-800 hover:text-indigo-600 px-3 py-2 rounded-md text-sm font-medium">
                FAQ
              </a>
            </div>
          </div>
        </div>
      </div>
    </nav>
  );
}
