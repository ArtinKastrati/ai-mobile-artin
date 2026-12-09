-- FoodRush seed data — generated from data/mockData.ts by supabase/generate-seed.js
-- Run in Supabase SQL Editor AFTER security-fix.sql. Safe to run again:
-- it adds missing rows and updates catalogue text/prices/photos, but never
-- deletes anything and never touches ratings (those come from real reviews).

insert into public.restaurants
  (id, name, cuisine, delivery_time, delivery_fee, min_order, image_url, categories, featured, price_range, description)
values
  ('1', 'Smoke & Fire Burgers', 'Amerikane • Burgers', '15-25 min', 0.99, 4, 'https://images.unsplash.com/photo-1568901346375-23c9450c58cd?w=800&auto=format&fit=crop', array['burger']::text[], true, '$$', 'Burgerat më të mira në Prishtinë — mish i freskët, salca sekrete.'),
  ('2', 'Napoli Pizza Co.', 'Italiane • Pizza', '20-35 min', 0, 5, 'https://images.unsplash.com/photo-1574071318508-1cdbab80d002?w=800&auto=format&fit=crop', array['pizza']::text[], true, '$$', 'Pizza napolitane e pjekur në furrë me dru, brumë 48 orësh.'),
  ('3', 'Sakura Sushi Bar', 'Japoneze • Sushi', '25-40 min', 1.49, 8, 'https://images.unsplash.com/photo-1553621042-f6e147245754?w=800&auto=format&fit=crop', array['sushi']::text[], false, '$$$', 'Sushi premium me peshk të freskët çdo ditë.'),
  ('4', 'Green Bowl Kitchen', 'Healthy • Salads', '10-20 min', 0.99, 4, 'https://images.unsplash.com/photo-1512621776951-a57141f2eefd?w=800&auto=format&fit=crop', array['salad']::text[], false, '$$', 'Bowl dhe salata të freskëta, të përgatitura çdo ditë.'),
  ('5', 'Sweet Tooth Bakery', 'Ëmbëlsira • Bakery', '15-30 min', 0.99, 3, 'https://images.unsplash.com/photo-1579954115545-a95591f28bfc?w=800&auto=format&fit=crop', array['dessert']::text[], false, '$', 'Torta, cookies dhe pastry të bëra me duart tona çdo mëngjes.'),
  ('6', 'Brew & Grind Cafe', 'Kafe • Snacks', '10-15 min', 0.99, 2, 'https://images.unsplash.com/photo-1495474472287-4d71bcdd2085?w=800&auto=format&fit=crop', array['coffee']::text[], false, '$', 'Kafe specialty dhe sandwichë artizanalë.'),
  ('7', 'Prishtina Döner & Kebab', 'Turke • Kebab • Doner', '10-20 min', 0.5, 3, 'https://images.unsplash.com/photo-1529006557810-274b9b2fc783?w=800&auto=format&fit=crop', array['kebab']::text[], true, '$', 'Doner dhe kebab autentik me mish të freskët dhe salca shtëpie.'),
  ('8', 'Crispy Wings House', 'Amerikane • Chicken • Wings', '15-25 min', 0.99, 4, 'https://images.unsplash.com/photo-1626645738196-c2a7c87a8f58?w=800&auto=format&fit=crop', array['chicken']::text[], true, '$', 'Wings të krokante dhe chicken strips me 8 salca për zgjedhje.'),
  ('9', 'La Pasta Fresca', 'Italiane • Pasta • Rizoto', '20-30 min', 0.99, 5, 'https://images.unsplash.com/photo-1621996346565-e3dbc646d9a9?w=800&auto=format&fit=crop', array['pasta']::text[], false, '$$', 'Pasta e freskët e bërë çdo ditë — receta italiane origjinale.'),
  ('10', 'Al Shawarma Express', 'Lindja e Mesme • Shawarma', '10-20 min', 0.5, 3, 'https://images.unsplash.com/photo-1633321702518-7feccafb94d5?w=800&auto=format&fit=crop', array['kebab']::text[], true, '$', 'Shawarma arabe me mish pule ose viçi, të pjekur ngadalë.'),
  ('11', 'Burek & Çaj Shtëpiak', 'Tradicionale • Burek • Pite', '10-20 min', 0.5, 2, 'https://images.unsplash.com/photo-1785884040273-345673bee948?w=800&auto=format&fit=crop', array['traditional']::text[], true, '$', 'Burek dhe pite tradicionale të Kosovës — receta e gjyshes.'),
  ('12', 'Taverna Kosovare', 'Tradicionale • Kosovare • Skarë', '20-35 min', 1, 6, 'https://images.unsplash.com/photo-1544025162-d76694265947?w=800&auto=format&fit=crop', array['traditional']::text[], false, '$$', 'Mish skarë, flija, tave kosi — ushqimi kosovar autentik.')
on conflict (id) do update set
  name = excluded.name, cuisine = excluded.cuisine, delivery_time = excluded.delivery_time,
  delivery_fee = excluded.delivery_fee, min_order = excluded.min_order, image_url = excluded.image_url,
  categories = excluded.categories, featured = excluded.featured, price_range = excluded.price_range,
  description = excluded.description;

insert into public.menu_items
  (id, restaurant_id, name, description, price, image_url, category, popular, modifier_groups)
values
  ('m1', '1', 'Classic Smash Burger', 'Dy patty, çedar, salcë speciale, turshi, qepë', 3.5, 'https://images.unsplash.com/photo-1568901346375-23c9450c58cd?w=400&auto=format&fit=crop', 'Burgers', true, '[{"title":"Zgjedh madhësinë","required":true,"multiSelect":false,"choices":[{"name":"Single Patty","price":0},{"name":"Double Patty","price":1},{"name":"Triple Patty","price":1.8}]},{"title":"Shto toping","required":false,"multiSelect":true,"choices":[{"name":"Çedar extra","price":0.3},{"name":"Bacon krokant","price":0.5},{"name":"Vezë e skuqur","price":0.4},{"name":"Jalapeño","price":0.2}]}]'::jsonb),
  ('m2', '1', 'BBQ Bacon Stack', 'Tri patty, bacon, salcë BBQ, qepë të karamelizuara', 4.8, 'https://images.unsplash.com/photo-1561758033-d89a9ad46330?w=400&auto=format&fit=crop', 'Burgers', true, null),
  ('m3', '1', 'Mushroom Swiss Burger', 'Patty, djathë zviceran, kërpudha të skuqura, aioli truffle', 4.2, 'https://images.unsplash.com/photo-1550317138-10000687a72b?w=400&auto=format&fit=crop', 'Burgers', false, null),
  ('m4', '1', 'Chicken Crispy Burger', 'Fileto pule e krokantë, salcë ranch, sallatë, domate', 3.8, 'https://images.unsplash.com/photo-1606755962773-d324e0a13086?w=400&auto=format&fit=crop', 'Chicken', true, null),
  ('m5', '1', 'Patate të Skuqura', 'Patate të prera me dorë, erëza shtëpie', 1.5, 'https://images.unsplash.com/photo-1573080496219-bb080dd4f877?w=400&auto=format&fit=crop', 'Sides', false, null),
  ('m6', '1', 'Onion Rings', 'Unaza qepë të krokanta me salcë dip', 1.8, 'https://images.unsplash.com/photo-1639024471283-03518883512d?w=400&auto=format&fit=crop', 'Sides', false, null),
  ('m7', '2', 'Margherita', 'Salcë domateje, mozzarella, borzilok i freskët', 5.5, 'https://images.unsplash.com/photo-1574071318508-1cdbab80d002?w=400&auto=format&fit=crop', 'Pizzas', true, '[{"title":"Zgjedh madhësinë","required":true,"multiSelect":false,"choices":[{"name":"Personale 25cm","price":0},{"name":"Mesatare 30cm","price":1.5},{"name":"E madhe 35cm","price":2.5}]},{"title":"Toping shtesë","required":false,"multiSelect":true,"choices":[{"name":"Mozzarella extra","price":0.5},{"name":"Salami pikant","price":0.7},{"name":"Kërpudha","price":0.5},{"name":"Ullinj","price":0.4},{"name":"Proshutë","price":0.7}]}]'::jsonb),
  ('m8', '2', 'Diavola', 'Salami pikant, mozzarella, djegëz, salcë domateje', 6.5, 'https://images.unsplash.com/photo-1628840042765-356cda07504e?w=400&auto=format&fit=crop', 'Pizzas', true, null),
  ('m9', '2', 'Quattro Stagioni', 'Proshutë, kërpudha, angjinare, ullinj, vezë', 7, 'https://images.unsplash.com/photo-1513104890138-7c749659a591?w=400&auto=format&fit=crop', 'Pizzas', false, null),
  ('m10', '2', 'Carbonara Pizza', 'Proshutë, vezë, krem, piper i zi, parmigiano', 7.5, 'https://images.unsplash.com/photo-1565299624946-b28f40a0ae38?w=400&auto=format&fit=crop', 'Pizzas', true, null),
  ('m11', '2', 'Calzone Classico', 'Brumë i mbyllur, proshutë, ricotta, mozzarella', 6, 'https://images.unsplash.com/photo-1528137871618-79d2761e3fd5?w=400&auto=format&fit=crop', 'Pizzas', false, null),
  ('m12', '3', 'Salmon Nigiri (x2)', 'Salmon premium atlantik mbi oriz sushi', 3.5, 'https://images.unsplash.com/photo-1654238117310-3771f78c6d6b?w=400&auto=format&fit=crop', 'Nigiri', true, null),
  ('m13', '3', 'Dragon Roll (8 copë)', 'Karkalec tempura, avokado, tuna, salcë spicy mayo', 7.5, 'https://images.unsplash.com/photo-1553621042-f6e147245754?w=400&auto=format&fit=crop', 'Rolls', true, null),
  ('m14', '3', 'California Roll (8 copë)', 'Gaforre, avokado, kastravec, ikra', 5.5, 'https://images.unsplash.com/photo-1559410545-0bdcd187e0a6?w=400&auto=format&fit=crop', 'Rolls', true, null),
  ('m15', '3', 'Tuna Sashimi (5 copë)', 'Tuna e freskët e prerë hollë, wasabi, xhenxhefil', 6, 'https://images.unsplash.com/photo-1534482421-64566f976cfa?w=400&auto=format&fit=crop', 'Nigiri', false, null),
  ('m16', '3', 'Miso Supë', 'Supë tradicionale japoneze me tofu dhe alga', 2, 'https://images.unsplash.com/photo-1744116927815-a04ba6629cf3?w=400&auto=format&fit=crop', 'Sides', false, null),
  ('m17', '4', 'Power Greens Bowl', 'Quinoa, kale, avokado, chickpeas, salcë tahini', 4.5, 'https://images.unsplash.com/photo-1512621776951-a57141f2eefd?w=400&auto=format&fit=crop', 'Bowls', true, null),
  ('m18', '4', 'Chicken Caesar Salad', 'Sallatë romane, pule e pjekur, kruton, parmigiano, salcë caesar', 4, 'https://images.unsplash.com/photo-1512852939750-1305098529bf?w=400&auto=format&fit=crop', 'Salads', true, null),
  ('m19', '4', 'Falafel Wrap', 'Falafel krokant, hummus, sallatë të freskëta, salcë tahini', 3.5, 'https://images.unsplash.com/photo-1788538397125-8fef2bf2af0b?w=400&auto=format&fit=crop', 'Sandwiches', false, null),
  ('m20', '4', 'Smoothie Vitaminë', 'Mango, ananas, spinaq, xhenxhefil, limon', 2.5, 'https://images.unsplash.com/photo-1494597564530-871f2b93ac55?w=400&auto=format&fit=crop', 'Drinks', false, null),
  ('m21', '5', 'Tortë Çokollatë', 'Brumë çokollatë i ngrohtë me akullore vanilje', 2.5, 'https://images.unsplash.com/photo-1563805042-7684c019e1cb?w=400&auto=format&fit=crop', 'Cakes', true, null),
  ('m22', '5', 'Cheesecake New York', 'Cheesecake kremoz me bazë biskotat, me salcë luleshtrydhe', 2.8, 'https://images.unsplash.com/photo-1533134242443-d4fd215305ad?w=400&auto=format&fit=crop', 'Cakes', true, null),
  ('m23', '5', 'Croissant Gjalpë', 'Croissant me gjalpë të freskët, krokant nga jashtë, i butë nga brenda', 1, 'https://images.unsplash.com/photo-1555507036-ab1f4038808a?w=400&auto=format&fit=crop', 'Desserts', false, null),
  ('m24', '5', 'Tiramisu', 'Tiramisu klasik italian me maskarpone dhe kafe', 2.5, 'https://images.unsplash.com/photo-1571877227200-a0d98ea607e9?w=400&auto=format&fit=crop', 'Desserts', true, null),
  ('m25', '5', 'Cookie Çokollatë (x3)', 'Cookie të ngrohta me copëza çokollatë të zezë', 1.5, 'https://images.unsplash.com/photo-1499636136210-6f4ee915583e?w=400&auto=format&fit=crop', 'Desserts', false, null),
  ('m26', '6', 'Flat White', 'Ristretto dyfishë, qumësht i avulluar kremoz', 1.5, 'https://images.unsplash.com/photo-1758205080201-b1abf57e96af?w=400&auto=format&fit=crop', 'Coffee', true, '[{"title":"Lloji i qumështit","required":true,"multiSelect":false,"choices":[{"name":"Qumësht i plotë","price":0},{"name":"Qumësht Oat","price":0.3},{"name":"Qumësht Almond","price":0.3},{"name":"Qumësht Soja","price":0.2}]},{"title":"Ëmbëlsues","required":false,"multiSelect":true,"choices":[{"name":"Mjaltë","price":0.2},{"name":"Shurup vanilje","price":0.2},{"name":"Shurup karamel","price":0.2}]}]'::jsonb),
  ('m27', '6', 'Cappuccino', 'Espresso, qumësht i avulluar, shkumë e bollshme', 1.2, 'https://images.unsplash.com/photo-1534778101976-62847782c213?w=400&auto=format&fit=crop', 'Coffee', true, null),
  ('m28', '6', 'Macchiato', 'Espresso me pikë qumështi — kafi i fortë dhe aromatik', 1, 'https://images.unsplash.com/photo-1485808191679-5f86510681a2?w=400&auto=format&fit=crop', 'Coffee', false, null),
  ('m29', '6', 'Frappuccino Karamel', 'Kafe e ftohtë me karamel, akull dhe krem', 2.5, 'https://images.unsplash.com/photo-1541167760496-1628856ab772?w=400&auto=format&fit=crop', 'Coffee', true, null),
  ('m30', '6', 'Sandwiq Pule & Avokado', 'Pule e pjekur, avokado, domate, rucola, majonezë limon', 2.5, 'https://images.unsplash.com/photo-1528735602780-2552fd46c7af?w=400&auto=format&fit=crop', 'Sandwiches', true, null),
  ('m31', '7', 'Doner Klasik', 'Mish viçi dhe qingji i pjekur ngadalë, sallatë, domate, salcë e bardhë', 2.5, 'https://images.unsplash.com/photo-1529006557810-274b9b2fc783?w=400&auto=format&fit=crop', 'Kebab', true, '[{"title":"Lloji i bukës","required":true,"multiSelect":false,"choices":[{"name":"Bukë pita","price":0},{"name":"Rulo (lavash)","price":0},{"name":"Pa bukë","price":-0.3}]},{"title":"Salcat","required":false,"multiSelect":true,"choices":[{"name":"Salcë e bardhë","price":0},{"name":"Salcë pikante","price":0},{"name":"Ketchup","price":0},{"name":"Majonezë","price":0}]}]'::jsonb),
  ('m32', '7', 'Doner Pule', 'Pule e marinuar, sallatë, domate, kosi, salcë humus', 2.5, 'https://images.unsplash.com/photo-1676300187013-7540d4e9440d?w=400&auto=format&fit=crop', 'Kebab', true, null),
  ('m33', '7', 'Iskender Kebab', 'Copëza doner mbi bukë pita, me salcë domateje dhe gjalpë të shkrirë', 4, 'https://images.unsplash.com/photo-1532636875304-0c89119d9b4d?w=400&auto=format&fit=crop', 'Kebab', true, null),
  ('m34', '7', 'Kebab Adana', 'Mish i grirë me erëza, në hell, me sallatë dhe bukë pita', 3.5, 'https://images.unsplash.com/photo-1555939594-58d7cb561ad1?w=400&auto=format&fit=crop', 'Kebab', false, null),
  ('m35', '7', 'Lahmacun (x2)', 'Petë e hollë turke me mish të grirë dhe erëza — pizza turke', 2, 'https://images.unsplash.com/photo-1777891257696-29f0d175f236?w=400&auto=format&fit=crop', 'Kebab', false, null),
  ('m36', '7', 'Patate Doner', 'Patate të skuqura me mish doner sipër dhe salca', 3, 'https://images.unsplash.com/photo-1573080496219-bb080dd4f877?w=400&auto=format&fit=crop', 'Sides', true, null),
  ('m37', '8', 'Wings Buffalo (x8)', 'Wings të krokanta me salcë buffalo pikante klasike', 4.5, 'https://images.unsplash.com/photo-1626645738196-c2a7c87a8f58?w=400&auto=format&fit=crop', 'Chicken', true, '[{"title":"Niveli i pikasisë","required":true,"multiSelect":false,"choices":[{"name":"E butë","price":0},{"name":"Mesatare","price":0},{"name":"Shumë pikante","price":0},{"name":"Extra Hot 🔥","price":0}]},{"title":"Salcë dip","required":false,"multiSelect":false,"choices":[{"name":"Ranch","price":0},{"name":"Blue Cheese","price":0},{"name":"BBQ","price":0},{"name":"Honey Mustard","price":0}]}]'::jsonb),
  ('m38', '8', 'Chicken Strips (x5)', 'Fileto pule të krokanta, pa kocka, me salcë sipër zgjedhjes', 3.8, 'https://images.unsplash.com/photo-1562967914-608f82629710?w=400&auto=format&fit=crop', 'Chicken', true, null),
  ('m39', '8', 'Whole Chicken i Pjekur', 'Pule e tërë e pjekur me erëza shtëpie, me patate', 6.5, 'https://images.unsplash.com/photo-1606728035253-49e8a23146de?w=400&auto=format&fit=crop', 'Chicken', true, null),
  ('m40', '8', 'Chicken Burger Crispy', 'Fileto e madhe pule krokante, speca të turshitura, salcë spicy', 3.5, 'https://images.unsplash.com/photo-1606755962773-d324e0a13086?w=400&auto=format&fit=crop', 'Chicken', false, null),
  ('m41', '8', 'Coleslaw & Patate', 'Sallatë kosi me lakër dhe karrota + patate të skuqura', 2, 'https://images.unsplash.com/photo-1781019450251-26e5ef42e089?w=400&auto=format&fit=crop', 'Sides', false, null),
  ('m42', '9', 'Spaghetti Carbonara', 'Pasta, proshutë, vezë, parmigiano, piper i zi', 5, 'https://images.unsplash.com/photo-1612874742237-6526221588e3?w=400&auto=format&fit=crop', 'Pasta', true, null),
  ('m43', '9', 'Penne Arrabbiata', 'Penne, salcë domateje pikante, hudër, borzilok', 4, 'https://images.unsplash.com/photo-1621996346565-e3dbc646d9a9?w=400&auto=format&fit=crop', 'Pasta', true, null),
  ('m44', '9', 'Tagliatelle me Salmon', 'Tagliatelle të freskëta, salmon, krem, kaperi, limon', 6.5, 'https://images.unsplash.com/photo-1563379926898-05f4575a45d8?w=400&auto=format&fit=crop', 'Pasta', true, null),
  ('m45', '9', 'Lasagna Bolognese', 'Lasagna me ragù viçi, béchamel, mozzarella, e pjekur në furrë', 5.5, 'https://images.unsplash.com/photo-1709429790175-b02bb1b19207?w=400&auto=format&fit=crop', 'Pasta', false, null),
  ('m46', '9', 'Rizoto Kërpudhash', 'Rizoto kremoz me kërpudha të ndryshme dhe parmigiano', 5, 'https://images.unsplash.com/photo-1476124369491-e7addf5db371?w=400&auto=format&fit=crop', 'Pasta', false, null),
  ('m47', '9', 'Supë Minestrona', 'Supë italiane me perime të freskëta dhe pasta', 2.5, 'https://images.unsplash.com/photo-1611068120813-eca5a8cbf793?w=400&auto=format&fit=crop', 'Sides', false, null),
  ('m48', '10', 'Shawarma Pule', 'Pule e marinuar, toum (hudër), turshi, domate, lavash', 2.8, 'https://images.unsplash.com/photo-1633321702518-7feccafb94d5?w=400&auto=format&fit=crop', 'Kebab', true, '[{"title":"Lloji i bukës","required":true,"multiSelect":false,"choices":[{"name":"Lavash (rulo)","price":0},{"name":"Pita","price":0}]},{"title":"Shto salcë","required":false,"multiSelect":true,"choices":[{"name":"Toum (hudër)","price":0},{"name":"Hummus","price":0.2},{"name":"Tahini","price":0},{"name":"Salcë pikante","price":0}]}]'::jsonb),
  ('m49', '10', 'Shawarma Miks (Pule+Viçi)', 'Miks pule dhe viçi me të gjitha shoqërimet', 3.5, 'https://images.unsplash.com/photo-1529006557810-274b9b2fc783?w=400&auto=format&fit=crop', 'Kebab', true, null),
  ('m50', '10', 'Pjatë Shawarma', 'Shawarma me oriz, sallatë fatuush, humus dhe bukë pita', 4.5, 'https://images.unsplash.com/photo-1771285119408-04cca3b35036?w=400&auto=format&fit=crop', 'Kebab', true, null),
  ('m51', '10', 'Falafel Wrap', 'Falafel krokant, tahini, sallatë, domate, turshi', 2.5, 'https://images.unsplash.com/photo-1632700081098-37dc1285cbfe?w=400&auto=format&fit=crop', 'Kebab', false, null),
  ('m52', '10', 'Hummus me Bukë Pita', 'Hummus shtëpiak me vajguri ulliri dhe paprika, me pita', 2, 'https://images.unsplash.com/photo-1697126248475-a537cc5cce28?w=400&auto=format&fit=crop', 'Sides', false, null),
  ('m53', '11', 'Burek me Mish', 'Burek tradicional me mish të grirë dhe erëza shtëpie', 1, 'https://images.unsplash.com/photo-1785884040273-345673bee948?w=400&auto=format&fit=crop', 'Tradicionale', true, '[{"title":"Shoqërim","required":false,"multiSelect":true,"choices":[{"name":"Kos (200ml)","price":0.5},{"name":"Ajran (350ml)","price":0.7}]}]'::jsonb),
  ('m54', '11', 'Burek me Djathë', 'Burek me djathë të bardhë kosovar, krokant dhe i shijshëm', 1, 'https://images.unsplash.com/photo-1785884040273-345673bee948?w=400&auto=format&fit=crop', 'Tradicionale', true, null),
  ('m55', '11', 'Pite Spinaqi (Byrek)', 'Pite shtëpie me spinaq dhe djathë të bardhë', 1.2, 'https://images.unsplash.com/photo-1782229295166-55ea1adb3cbe?w=400&auto=format&fit=crop', 'Tradicionale', true, null),
  ('m56', '11', 'Burek me Patate', 'Burek me mbushje patatesh të kalitura me erëza', 0.9, 'https://images.unsplash.com/photo-1785884040273-345673bee948?w=400&auto=format&fit=crop', 'Tradicionale', false, null),
  ('m57', '11', 'Çaj Mali (350ml)', 'Çaj mali kosovar natyral me mjaltë', 0.8, 'https://images.unsplash.com/photo-1556679343-c7306c1976bc?w=400&auto=format&fit=crop', 'Drinks', false, null),
  ('m58', '11', 'Akullore Ballkone (x2)', 'Akullore tradicionale ballkanike — vanilje ose çokollatë', 1, 'https://images.unsplash.com/photo-1580915411954-282cb1b0d780?w=400&auto=format&fit=crop', 'Desserts', false, null),
  ('m59', '12', 'Tave Kosi', 'Mish qingji i pjekur me kos dhe vezë — specialiteti kombëtar', 5, 'https://images.unsplash.com/photo-1777199311086-ec5ff230aefd?w=400&auto=format&fit=crop', 'Tradicionale', true, null),
  ('m60', '12', 'Flija Kosovare', 'Flija tradicionale me krem dhe mjaltë — e pjekur ngadalë', 4, 'https://images.unsplash.com/photo-1731173432456-03df445fad64?w=400&auto=format&fit=crop', 'Tradicionale', true, null),
  ('m61', '12', 'Qofte Skarë (x6)', 'Qofte viçi dhe qingji të pjekura në skarë, me sallatë', 4.5, 'https://images.unsplash.com/photo-1529042410759-befb1204b468?w=400&auto=format&fit=crop', 'Tradicionale', true, null),
  ('m62', '12', 'Pule Skarë me Perime', 'Gjysmë pule e marinuar në skarë me perime të pjekura', 5.5, 'https://images.unsplash.com/photo-1633683789521-99cba8ec5d1b?w=400&auto=format&fit=crop', 'Tradicionale', false, null),
  ('m63', '12', 'Sallatë Shqiptare', 'Domate, kastravec, spec, qepë, djathë i bardhë, vaj ulliri', 2.5, 'https://images.unsplash.com/photo-1512621776951-a57141f2eefd?w=400&auto=format&fit=crop', 'Salads', true, null),
  ('m64', '12', 'Bakllavë (x4 copë)', 'Bakllava tradicionale me arra dhe mjaltë', 2, 'https://images.unsplash.com/photo-1676014959543-81df1079b423?w=400&auto=format&fit=crop', 'Desserts', true, null)
on conflict (id) do update set
  restaurant_id = excluded.restaurant_id, name = excluded.name, description = excluded.description,
  price = excluded.price, image_url = excluded.image_url, category = excluded.category,
  popular = excluded.popular, modifier_groups = excluded.modifier_groups;

insert into public.reviews (id, restaurant_id, user_name, rating, comment, date)
values
  ('rev1', '1', 'John Doe', 5, 'Best burgers in town! Wagyu beef was cooked to perfection.', '2 days ago'),
  ('rev2', '1', 'Sarah Jenkins', 4, 'Loved the bacon stack, but fries were a bit cold.', '1 week ago'),
  ('rev3', '2', 'Luca Rossi', 5, 'Real wood-fired Neapolitan pizza. Sauce is sweet and authentic.', '3 days ago'),
  ('rev4', '2', 'Elena D.', 4, 'Very tasty Margherita, took slightly longer than expected.', '5 days ago')
on conflict (id) do nothing;

select public.refresh_restaurant_rating(id) from public.restaurants;
