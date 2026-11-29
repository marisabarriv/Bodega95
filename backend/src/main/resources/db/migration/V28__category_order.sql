-- =========================================================
-- V28 (Bodega 95): orden de las categorías en Vender.
-- Comida, Bebidas y Café primero; las demás después. Solo cambia las
-- categorías con esos nombres (las que crea la app al arrancar).
-- =========================================================

UPDATE product_category
   SET display_order = CASE lower(name)
           WHEN 'comida' THEN 1
           WHEN 'bebidas' THEN 2
           WHEN 'café' THEN 3
           WHEN 'cafe' THEN 3
           WHEN 'cerveza' THEN 4
           WHEN 'insumos y desechables' THEN 5
           WHEN 'almuerzos' THEN 6
       END
 WHERE lower(name) IN ('comida', 'bebidas', 'café', 'cafe', 'cerveza',
                       'insumos y desechables', 'almuerzos');
