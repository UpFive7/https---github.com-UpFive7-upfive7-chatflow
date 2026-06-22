import React from "react";
import testimonialImg from "../assets/testimonial1.png";

const testimonials = [
  {
    name: "Carla Silva",
    role: "Gerente de Vendas",
    quote:
      "O UpFive7 aumentou nossa taxa de conversão em 35% em apenas 2 meses!",
    img: testimonialImg,
  },
  {
    name: "Rafael Gomes",
    role: "Fundador",
    quote:
      "A integração com WhatsApp trouxe um canal direto com clientes, reduzindo o tempo de resposta.",
    img: testimonialImg,
  },
];

export default function Testimonials() {
  return (
    <section className="bg-gray-50 py-16">
      <div className="max-w-6xl mx-auto text-center">
        <h2 className="text-3xl font-bold mb-8">Depoimentos</h2>
        <div className="grid gap-8 md:grid-cols-2">
          {testimonials.map((t, i) => (
            <div
              key={i}
              className="rounded-xl bg-white p-6 shadow-md flex flex-col items-center"
            >
              <img
                src={t.img}
                alt={t.name}
                className="w-24 h-24 rounded-full mb-4 object-cover"
              />
              <p className="italic mb-4">“{t.quote}”</p>
              <p className="font-semibold">{t.name}</p>
              <p className="text-sm text-gray-600">{t.role}</p>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
