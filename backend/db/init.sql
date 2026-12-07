-- =====================================================================
-- Dona BCS · Esquema PostgreSQL + datos semilla (ILUSTRATIVOS)
-- Se ejecuta automáticamente la PRIMERA vez que se crea el volumen de
-- datos (docker-entrypoint-initdb.d). Para volver a sembrar:
--   docker compose down -v && docker compose up -d --build
--
-- Privacidad (LFPDPPP / NOM-253-SSA1-2012):
--   * teléfono y comprobante médico son datos sensibles: la API solo los
--     entrega en el detalle de una solicitud, nunca en los listados.
--   * suscripciones_notificaciones NO guarda datos personales: solo un
--     token anónimo del dispositivo, el tipo de sangre y el municipio.
-- =====================================================================

SET client_encoding = 'UTF8';
SET timezone = 'America/Mazatlan';  -- hora de Baja California Sur

-- ---------------------------------------------------------------------
-- Catálogos
-- ---------------------------------------------------------------------
CREATE TABLE municipios (
  id     SMALLINT PRIMARY KEY,
  nombre VARCHAR(20) NOT NULL UNIQUE
);

CREATE TABLE hospitales (
  id           SMALLINT PRIMARY KEY,
  nombre       VARCHAR(120) NOT NULL UNIQUE,
  municipio_id SMALLINT NOT NULL REFERENCES municipios (id),
  horario      VARCHAR(80) NOT NULL DEFAULT '',
  orden        SMALLINT NOT NULL DEFAULT 99
);

-- ---------------------------------------------------------------------
-- Solicitudes de sangre
--   hospital / municipio / horario se guardan también como texto para
--   conservar el dato histórico aunque cambie el catálogo.
-- ---------------------------------------------------------------------
CREATE TABLE solicitudes (
  id                 SERIAL PRIMARY KEY,
  paciente_nombre    VARCHAR(80)  NOT NULL CHECK (char_length(paciente_nombre) >= 3),
  tipo_sangre        VARCHAR(3)   NOT NULL CHECK (tipo_sangre IN ('O-','O+','A-','A+','B-','B+','AB-','AB+')),
  componente         VARCHAR(40)  NOT NULL CHECK (componente IN ('Sangre total','Plaquetas','Plasma','Concentrado eritrocitario')),
  unidades_reunidas  SMALLINT     NOT NULL DEFAULT 0,
  unidades_totales   SMALLINT     NOT NULL CHECK (unidades_totales BETWEEN 1 AND 30),
  hospital_id        SMALLINT     REFERENCES hospitales (id) ON DELETE SET NULL,
  hospital           VARCHAR(120) NOT NULL,
  municipio          VARCHAR(20)  NOT NULL REFERENCES municipios (nombre),
  motivo             VARCHAR(120) NOT NULL CHECK (char_length(motivo) >= 3),
  urgencia           VARCHAR(10)  NOT NULL CHECK (urgencia IN ('critica','alta')),
  estado             VARCHAR(12)  NOT NULL DEFAULT 'pendiente'
                     CHECK (estado IN ('pendiente','verificada','rechazada','completada')),
  telefono           VARCHAR(12)  NOT NULL CHECK (telefono ~ '^\d{3}-\d{3}-\d{4}$'),
  comprobante_url    TEXT,                 -- data URL Base64 (o URL de un almacenamiento de archivos)
  comprobante_nombre VARCHAR(255),
  comprobante_tipo   VARCHAR(40),
  comprobante_tamano INTEGER,
  horario            VARCHAR(80)  NOT NULL DEFAULT '',
  motivo_rechazo     VARCHAR(200),
  created_at         TIMESTAMPTZ  NOT NULL DEFAULT now(),
  updated_at         TIMESTAMPTZ  NOT NULL DEFAULT now(),
  verified_at        TIMESTAMPTZ,
  completed_at       TIMESTAMPTZ,
  CHECK (unidades_reunidas BETWEEN 0 AND unidades_totales)
);

CREATE INDEX solicitudes_estado_idx ON solicitudes (estado);

-- ---------------------------------------------------------------------
-- Publicaciones: campañas (eventos) y artículos informativos
--   fecha_horario = fecha y hora de inicio (hora local de BCS)
--   hora_fin      = hora de término de la campaña
-- ---------------------------------------------------------------------
CREATE TABLE publicaciones (
  id             SERIAL PRIMARY KEY,
  tipo           VARCHAR(10)  NOT NULL CHECK (tipo IN ('campana','articulo')),
  titulo         VARCHAR(100) NOT NULL CHECK (char_length(titulo) >= 5),
  institucion    VARCHAR(100),
  municipio      VARCHAR(20)  REFERENCES municipios (nombre),
  fecha_horario  TIMESTAMP,
  hora_fin       TIME,
  sede           VARCHAR(120),
  categoria      VARCHAR(40)  CHECK (categoria IN ('Requisitos NOM-253','Mitos y Realidades','Cuidados del Donante')),
  tiempo_lectura SMALLINT     CHECK (tiempo_lectura BETWEEN 1 AND 60),
  resumen        VARCHAR(200),
  contenido      TEXT         NOT NULL,
  estado         VARCHAR(12)  NOT NULL DEFAULT 'publicada' CHECK (estado IN ('borrador','publicada','archivada')),
  created_at     TIMESTAMPTZ  NOT NULL DEFAULT now(),
  updated_at     TIMESTAMPTZ  NOT NULL DEFAULT now(),
  CHECK (tipo <> 'campana' OR (institucion IS NOT NULL AND municipio IS NOT NULL AND fecha_horario IS NOT NULL
                               AND hora_fin IS NOT NULL AND sede IS NOT NULL)),
  CHECK (tipo <> 'articulo' OR (categoria IS NOT NULL AND tiempo_lectura IS NOT NULL AND resumen IS NOT NULL))
);

CREATE INDEX publicaciones_tipo_idx ON publicaciones (tipo, estado);

-- ---------------------------------------------------------------------
-- Preferencias de alertas elegidas en el header ("Mi sangre")
--   endpoint_token: identificador ANÓNIMO generado en el navegador
--   (o el endpoint de Web Push cuando se implemente). Sin nombre, correo
--   ni teléfono.
-- ---------------------------------------------------------------------
CREATE TABLE suscripciones_notificaciones (
  id             SERIAL PRIMARY KEY,
  tipo_sangre    VARCHAR(3)   NOT NULL CHECK (tipo_sangre IN ('O-','O+','A-','A+','B-','B+','AB-','AB+')),
  municipio      VARCHAR(20)  REFERENCES municipios (nombre),   -- NULL = todos los municipios
  endpoint_token VARCHAR(512) NOT NULL UNIQUE,
  created_at     TIMESTAMPTZ  NOT NULL DEFAULT now(),
  updated_at     TIMESTAMPTZ  NOT NULL DEFAULT now()
);

-- =====================================================================
-- DATOS SEMILLA (los mismos del respaldo local del frontend)
-- =====================================================================
INSERT INTO municipios (id, nombre) VALUES
  (1, 'La Paz'), (2, 'Los Cabos'), (3, 'Comondú'), (4, 'Loreto'), (5, 'Mulegé');

-- Los id coinciden con public/data/solicitudes.json (el formulario envía hospital_id)
INSERT INTO hospitales (id, orden, nombre, municipio_id, horario) VALUES
  (1, 1, 'Hospital General Juan María de Salvatierra', 1, 'Lun–vie · 07:00 a 12:00 h'),
  (3, 2, 'HGZ No. 1 IMSS La Paz',                      1, 'Lun–vie · 07:00 a 10:30 h'),
  (7, 3, 'Clínica Hospital ISSSTE',                    1, 'Lun–vie · 07:00 a 11:00 h'),
  (2, 4, 'Hospital General de Cabo San Lucas',         2, 'Lun–sáb · 07:00 a 11:00 h'),
  (4, 5, 'Hospital General de Ciudad Constitución',    3, 'Lun–vie · 07:30 a 11:00 h'),
  (5, 6, 'Hospital General de Loreto',                 4, 'Lun–vie · 08:00 a 12:00 h'),
  (6, 7, 'Hospital General de Santa Rosalía',          5, 'Lun–vie · 07:00 a 11:00 h'),
  (8, 8, 'CETS BCS',                                   1, 'Lun–sáb · 07:00 a 13:00 h');

-- Pacientes y teléfonos FICTICIOS
INSERT INTO solicitudes (id, paciente_nombre, tipo_sangre, componente, unidades_reunidas, unidades_totales,
                         hospital_id, hospital, municipio, horario, motivo, urgencia, estado, telefono,
                         created_at, updated_at, verified_at)
SELECT s.id, s.paciente, s.tipo, s.componente, s.reunidas, s.totales,
       h.id, h.nombre, m.nombre, h.horario, s.motivo, s.urgencia, 'verificada', s.telefono,
       s.creada::timestamptz, s.creada::timestamptz, s.verificada::timestamptz
FROM (VALUES
  (1, 'Carlos Eduardo Mendoza',    'O-',  'Sangre total', 1, 6, 1, 'Cirugía de urgencia',               'critica', '612-000-0101', '2026-12-06 11:48-07', '2026-12-06 11:55-07'),
  (2, 'Sofía Valentina Ruiz',      'A+',  'Sangre total', 1, 5, 2, 'Atención obstétrica de urgencia',   'critica', '624-000-0202', '2026-12-06 11:25-07', '2026-12-06 11:32-07'),
  (3, 'Mateo Alejandro Castro',    'B+',  'Plaquetas',    2, 5, 3, 'Tratamiento oncológico',            'alta',    '612-000-0303', '2026-12-06 10:40-07', '2026-12-06 10:50-07'),
  (4, 'Ana Lucía Hernández',       'O+',  'Sangre total', 1, 4, 4, 'Cirugía programada',                'alta',    '613-000-0404', '2026-12-06 09:40-07', '2026-12-06 09:50-07'),
  (5, 'Valeria Fernanda González', 'A-',  'Sangre total', 1, 3, 5, 'Atención a paciente hospitalizado', 'alta',    '613-000-0505', '2026-12-06 09:10-07', '2026-12-06 09:20-07'),
  (6, 'José Manuel Ramírez',       'AB+', 'Plaquetas',    2, 4, 6, 'Tratamiento de anemia severa',      'alta',    '615-000-0606', '2026-12-06 08:30-07', '2026-12-06 08:40-07')
) AS s (id, paciente, tipo, componente, reunidas, totales, hospital_id, motivo, urgencia, telefono, creada, verificada)
JOIN hospitales h ON h.id = s.hospital_id
JOIN municipios m ON m.id = h.municipio_id;

SELECT setval(pg_get_serial_sequence('solicitudes', 'id'), (SELECT MAX(id) FROM solicitudes));

-- Campañas (la campaña móvil queda programada para el día en que se crea la BD)
INSERT INTO publicaciones (id, tipo, titulo, institucion, municipio, fecha_horario, hora_fin, sede, contenido, created_at) VALUES
(1, 'campana', 'Jornada Universitaria de Donación Altruista', 'UABCS Campus La Paz & CETS BCS', 'La Paz',
 TIMESTAMP '2027-11-15 08:00', TIME '14:00', 'Poliforo Cultural Universitario, La Paz',
 E'La comunidad universitaria de la UABCS y el Centro Estatal de la Transfusión Sanguínea (CETS BCS) invitan a estudiantes, docentes, personal y público en general a donar sangre de forma voluntaria y altruista.\n\n## Requisitos básicos\n- Tener entre 18 y 65 años.\n- Pesar más de 50 kg.\n- Presentar identificación oficial vigente con fotografía.\n- Haber dormido bien y no estar en ayuno: desayuna ligero y evita alimentos grasosos.\n- No haber consumido bebidas alcohólicas en las 48 horas previas.\n\n## ¿Cómo participar?\nAcude al Poliforo Cultural Universitario en el horario indicado. El personal del banco de sangre hará una entrevista y una valoración breve para confirmar que puedes donar. Todo el proceso dura alrededor de una hora.\n\nUna sola donación puede ayudar hasta a tres pacientes. ¡Te esperamos!',
 TIMESTAMPTZ '2026-10-20 09:00-07'),
(2, 'campana', 'Campaña Móvil: Dona Vida en San José', 'HGZ No. 38 IMSS', 'Los Cabos',
 CURRENT_DATE + TIME '09:00', TIME '15:00', 'San José del Cabo, BCS',
 E'La unidad móvil de donación del HGZ No. 38 IMSS recorre San José del Cabo para acercar la donación de sangre a la comunidad y abastecer al banco de sangre de Los Cabos.\n\n## Antes de acudir\n- Lleva identificación oficial vigente con fotografía.\n- Come algo ligero y bebe suficiente agua.\n- Si te hiciste un tatuaje o perforación en los últimos 12 meses, todavía no podrás donar.\n\nNo necesitas ser derechohabiente del IMSS para participar. El personal de salud te orientará durante todo el proceso.',
 TIMESTAMPTZ '2026-11-28 08:00-07');

-- Artículos informativos
INSERT INTO publicaciones (id, tipo, titulo, categoria, tiempo_lectura, resumen, contenido, created_at) VALUES
(3, 'articulo', '¿Puedo donar sangre? Empieza aquí', 'Requisitos NOM-253', 3,
 'Conoce cómo se valora tu elegibilidad y qué información confirmar con el banco de sangre.',
 E'En México, la donación de sangre se rige por la Norma Oficial Mexicana NOM-253-SSA1-2012. Su objetivo es proteger tanto a quien dona como a quien recibe la transfusión.\n\n## Requisitos generales\n- Tener entre 18 y 65 años de edad.\n- Pesar 50 kg o más.\n- Sentirte en buen estado de salud el día de la donación.\n- Presentar una identificación oficial vigente con fotografía.\n\n## Situaciones que pueden posponer tu donación\n- Haberte hecho un tatuaje, perforación o acupuntura en los últimos 12 meses.\n- Haber tenido fiebre, gripe o alguna infección reciente.\n- Estar tomando ciertos medicamentos, como antibióticos.\n- Embarazo, parto o lactancia reciente.\n- Haber donado sangre total hace menos de 2 meses.\n\n## La valoración\nAntes de donar, el personal del banco de sangre te hará una entrevista confidencial y revisará tu presión arterial, temperatura, pulso y hemoglobina. Responde con sinceridad: es la mejor forma de cuidar tu salud y la del paciente.\n\nEsta información es orientativa. La decisión final la toma el personal de salud del banco de sangre.',
 TIMESTAMPTZ '2026-09-01 09:00-07'),
(4, 'articulo', 'Donar sangre: resolvamos tus dudas', 'Mitos y Realidades', 3,
 'Información clara para reconocer mitos frecuentes y acercarte a la donación con confianza.',
 E'Muchas personas no donan por ideas equivocadas. Aquí aclaramos algunas de las más comunes.\n\n## «Donar sangre engorda o adelgaza»\nFalso. La donación no cambia tu peso ni tu metabolismo.\n\n## «Me pueden contagiar alguna enfermedad»\nFalso. Todo el material que se usa es estéril, nuevo y desechable. Se abre frente a ti y se usa una sola vez.\n\n## «Me voy a quedar sin sangre»\nFalso. En una donación se extraen alrededor de 450 mL, y el cuerpo recupera ese volumen de líquido en uno o dos días.\n\n## «Si tengo un tatuaje nunca podré donar»\nFalso. Solo debes esperar 12 meses desde que te lo hiciste.\n\n## «Duele mucho»\nSolo sentirás un piquete breve al inicio. La extracción dura entre 8 y 15 minutos.\n\nSi tienes una duda específica sobre tu caso, consúltala con el personal del banco de sangre.',
 TIMESTAMPTZ '2026-09-02 09:00-07'),
(5, 'articulo', 'Antes y después de donar, cuídate', 'Cuidados del Donante', 3,
 'Prepara tu visita y conoce la importancia de seguir las indicaciones del personal de salud.',
 E'Unos cuidados sencillos hacen que la donación sea una experiencia tranquila y segura.\n\n## Antes de donar\n- Duerme bien la noche anterior.\n- No acudas en ayuno: come algo ligero y evita los alimentos grasosos.\n- Bebe suficiente agua.\n- Evita las bebidas alcohólicas en las 48 horas previas.\n- Lleva tu identificación oficial vigente.\n\n## Después de donar\n- Mantén presión sobre el sitio del piquete durante unos minutos.\n- Toma el refrigerio que te ofrezcan y quédate unos minutos en reposo.\n- Bebe más líquidos de lo habitual durante el día.\n- Evita cargar objetos pesados con ese brazo y no hagas ejercicio intenso ese día.\n- Si sientes mareo, acuéstate y eleva las piernas.\n\nSi tienes alguna molestia que no desaparece, comunícate con el banco de sangre donde donaste.',
 TIMESTAMPTZ '2026-09-03 09:00-07');

SELECT setval(pg_get_serial_sequence('publicaciones', 'id'), (SELECT MAX(id) FROM publicaciones));
