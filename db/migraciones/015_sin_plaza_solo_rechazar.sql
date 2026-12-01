-- Migración 015: Gerencia Comercial solo puede RECHAZAR las propiedades de ciudades sin plaza.
-- Antes también podía asignarlas a una plaza existente (cuando el dueño escribía mal la ciudad). Se decidió que
-- ya no: si el dueño se equivocó, el aviso de rechazo lo invita a registrar la propiedad otra vez con la ciudad
-- correcta. La ruta de asignar se eliminó del backend; aquí solo se corrige la descripción del permiso.
-- Idempotente: correrla dos veces deja lo mismo.
USE sagi;

UPDATE permiso
   SET descripcion = 'Rechazar las solicitudes de propiedades en ciudades sin plaza (el dueño recibe un aviso con las ciudades donde sí hay plaza)'
 WHERE codigo = 'plazas.resolver';
