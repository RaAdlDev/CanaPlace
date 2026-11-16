import { HandCoins, Handshake, Users } from 'lucide-react'

/** Banner de confianza / propósito de la plataforma. */
export default function TrustBanner() {
  const puntos = [
    { icono: HandCoins, titulo: '100% gratuito', texto: 'Publicar y buscar negocios no cuesta nada, ni hoy ni mañana.' },
    { icono: Users, titulo: 'Para la comunidad local', texto: 'Conectamos a vecinos con los emprendedores de su zona.' },
    { icono: Handshake, titulo: 'Sin intermediarios ni pagos en línea', texto: 'Tú tratas directo con el negocio, por llamada o WhatsApp.' },
  ]

  return (
    <section className="confianza" aria-label="Nuestro propósito">
      <div className="contenedor confianza-grid">
        {puntos.map(({ icono: Icono, titulo, texto }) => (
          <div key={titulo} className="confianza-item">
            <span className="confianza-icono"><Icono size={24} aria-hidden="true" /></span>
            <h3>{titulo}</h3>
            <p>{texto}</p>
          </div>
        ))}
      </div>
    </section>
  )
}