import { z } from 'zod'

/**
 * Sin compilación dinámica: zod probaría `new Function`, que nuestra política de seguridad (CSP, sin
 * 'unsafe-eval') bloquea y reporta como violación aunque zod lo tolere.
 * Debe importarse PRIMERO en main.tsx: los esquemas de las pantallas se construyen al importarse, y zod lee
 * esta opción en ese momento. Con pocos campos por formulario, la validación sin compilar no cuesta nada.
 */
z.config({ jitless: true })
