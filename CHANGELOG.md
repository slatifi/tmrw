## [1.3.0](https://github.com/slatifi/tmrw/compare/v1.2.1...v1.3.0) (2026-06-26)

### Features

* allow email verification to be disabled ([656dba3](https://github.com/slatifi/tmrw/commit/656dba3d96cd0cfefdfaa426c61f7be23c6ffba0))
* **api:** allow snomed service to use closure db instead of api ([97d7f4b](https://github.com/slatifi/tmrw/commit/97d7f4bdbe06f7cbff015c5b05c72be1f03392f3))
* **api:** create script to generate transitive closure from snomed release ([3bbf3e7](https://github.com/slatifi/tmrw/commit/3bbf3e779ab64756b699eac94435b2c73d46186a))
* **proxy:** create proxy custom image ([ed8a9dd](https://github.com/slatifi/tmrw/commit/ed8a9dd6d57a14e80067d5de47b0c831e4ee6fa8))
* **web:** add links to guideline to interaction key ([763c5b2](https://github.com/slatifi/tmrw/commit/763c5b28c13893b743d1fb0033089df420a4da47))

### Bug Fixes

* **api:** correct typo in side effect interaction rule ([ca0dc16](https://github.com/slatifi/tmrw/commit/ca0dc16fe07f20682e3857fcaa32e413e6e0d88b))
* **api:** multiple snomed service instantiation ([75af600](https://github.com/slatifi/tmrw/commit/75af6007defe82cebf3bcf044f599074f7a4c8a0))
* **api:** snomed subsumes cache never worked, change key to string over object ([b39b3d2](https://github.com/slatifi/tmrw/commit/b39b3d223fcaccb7ab68a36dba071d9fd982f2da))
## [1.2.1](https://github.com/slatifi/tmrw/compare/v1.2.0...v1.2.1) (2026-02-22)

### Performance Improvements

* **build:** use matrix strategy for multi-arch builds ([8ccf345](https://github.com/slatifi/tmrw/commit/8ccf3454ac89c171c431a8532c0b368fcef89a53))
## [1.2.0](https://github.com/slatifi/tmrw/compare/v1.1.1...v1.2.0) (2026-02-11)

### Features

* add duplicate and modify workflow ([1ae6cd7](https://github.com/slatifi/tmrw/commit/1ae6cd7c5a0335e730c3e54b3590f11511724955))

### Bug Fixes

* fix prisma version in Dockerfile ([9b1a8f3](https://github.com/slatifi/tmrw/commit/9b1a8f3ceaa7a7c15d56a7a2170e2a8f815ce1cb))
* **web:** reorder action prefix field ([141010d](https://github.com/slatifi/tmrw/commit/141010d012a072db017943c363528e8ef607c008))
## [1.1.1](https://github.com/slatifi/tmrw/compare/v1.1.0...v1.1.1) (2025-10-23)

### Features

* **web:** add visual indicator in interaction diagram for guidelines ([acc0859](https://github.com/slatifi/tmrw/commit/acc0859ef58236ba3cf2512cd4bffc455267ef43))

### Bug Fixes

* **web:** create a more robust InteractionEdge offset algorithm ([5c68260](https://github.com/slatifi/tmrw/commit/5c6826063aba07cd9cc1aae99b5e97b2e96c4847))

### Reverts

* remove Dockerfile deps step ([6f5e7b3](https://github.com/slatifi/tmrw/commit/6f5e7b393325a3ea548ae3177913d2767d409aab))
## [1.1.0](https://github.com/slatifi/tmrw/compare/v1.0.2...v1.1.0) (2025-10-22)

### Features

* **api:** add admin plugin to db ([435d48c](https://github.com/slatifi/tmrw/commit/435d48c5fd185c5901326b871a492e11a4e2f0f8))
* **web:** admin panel for managing users ([6e6a013](https://github.com/slatifi/tmrw/commit/6e6a013d5f774915845d6d5e58f15a80ed646399))
* **web:** prevent actions on your own user ([ec59617](https://github.com/slatifi/tmrw/commit/ec5961797191b92f976fef43d2a5378d0e9a041a))
## [1.0.2](https://github.com/slatifi/tmrw/compare/v1.0.1...v1.0.2) (2025-10-17)

### Bug Fixes

* **web:** use better spacing for multiline contributions ([23b5c81](https://github.com/slatifi/tmrw/commit/23b5c816837bee36c80a6b4438191c7529cd4339))
## [1.0.1](https://github.com/slatifi/tmrw/compare/v1.0.0...v1.0.1) (2025-10-17)

### Bug Fixes

* **proxy:** update Caddy to use catch-all ([4732a01](https://github.com/slatifi/tmrw/commit/4732a01128608d9806959ad447f20ec6367b3625))

### Performance Improvements

* **proxy:** add package install caching to speed to future builds ([12b7556](https://github.com/slatifi/tmrw/commit/12b755665d2603f183a561210da3c852bf24a5a4))
## 1.0.0 (2025-10-16)

### Features

* add Caddy ([a371fd3](https://github.com/slatifi/tmrw/commit/a371fd3a7f50ed27f874891d78dd2df8d0bda7c1))
* Add CI actions ([00777a0](https://github.com/slatifi/tmrw/commit/00777a0cb20541f4e0320faccc6d07ccefc6dab6))
* Add frontend auth and route protection ([0644b17](https://github.com/slatifi/tmrw/commit/0644b177530aae5ee0d5ffd56c05489a884dff54))
* Add sidebar base layout ([245e37f](https://github.com/slatifi/tmrw/commit/245e37f04f65e2745be71224b485704358237409))
* **api:** add deep GET endpoint for guideline ([85c586c](https://github.com/slatifi/tmrw/commit/85c586cba41477257e83dda1c04868a507485a0d))
* **api:** add email verification on account creation ([153742b](https://github.com/slatifi/tmrw/commit/153742b0cf2326419818a6aff96da3270a68388c))
* **api:** add factory for interaction detection ([fb16c03](https://github.com/slatifi/tmrw/commit/fb16c0327953126e96c151ddd4dd5e84d3515b4c))
* **api:** add guideline endpoints ([a39766b](https://github.com/slatifi/tmrw/commit/a39766b7deb72f3e6dcb246eff01b1723c29375c))
* **api:** add rest of TMR model endpoints ([c386383](https://github.com/slatifi/tmrw/commit/c386383afe5f3c1fd88609bc7ced631e73de6d94))
* **api:** add SNOMED auth route and actionPrefix to the recommendation model ([916d03f](https://github.com/slatifi/tmrw/commit/916d03ffa2b3712e82f536403b849966dc6dd178))
* **api:** add TMR models ([bc94d8a](https://github.com/slatifi/tmrw/commit/bc94d8aab4ca6cf510c61699bc91e6235a03695b))
* **api:** create rules for other interaction types in TMR ([fb124a9](https://github.com/slatifi/tmrw/commit/fb124a9acebb492d8ea6d52141faf9d062f7f280))
* **api:** implement public guideline logic for sharing ([08e383e](https://github.com/slatifi/tmrw/commit/08e383ef2336867f73dc88118506664f82b5d4be))
* dashboard view with guideline stats ([a5cae20](https://github.com/slatifi/tmrw/commit/a5cae20f99f29c0bccab8abcdd394ed6e19f0785))
* dockerise application ([3827b5e](https://github.com/slatifi/tmrw/commit/3827b5e1613e824dc6d85ad78f721c0e23eb21c5))
* Initialise auth backend with Better Auth ([8ac8ba6](https://github.com/slatifi/tmrw/commit/8ac8ba64d816a2fe75a74f09daa4234ec7cd5705))
* Password reset ([41f33eb](https://github.com/slatifi/tmrw/commit/41f33eb000e000def812b3376e3d572f6644f141))
* **web:** add base for guideline builder ([fa16279](https://github.com/slatifi/tmrw/commit/fa162792ece2bcc2809e9c4e14a0cf8eca4947ec))
* **web:** add base for interaction route and separate contribution component ([f1c2b93](https://github.com/slatifi/tmrw/commit/f1c2b93adfcc68e527f3ac7edd5a9085d7ce4736))
* **web:** add components to build and visualise the guidelines ([dc6cea0](https://github.com/slatifi/tmrw/commit/dc6cea0da45516a106029ca23cdaf16eb89e8a5c))
* **web:** add smart edges to avoid overlap and persistent snomed cache ([48e005e](https://github.com/slatifi/tmrw/commit/48e005ef056db0c4c2ad62b841b95d36d0d0108b))
* **web:** create guideline viewer for public guidelines ([8574ba6](https://github.com/slatifi/tmrw/commit/8574ba63e8da961aefc39e00e066fa605878c487))
* **web:** implement SNOMED codes for actions and properties ([49834d9](https://github.com/slatifi/tmrw/commit/49834d9947af3a8d1321dde9e0a7be61c1aa44c4))
* **web:** manage account page ([697f34c](https://github.com/slatifi/tmrw/commit/697f34cd3e02d6a329e9acecf2bf63884a123c5f))
* **web:** partial - creating the xyflow canvas for interaction mapping ([9b569a3](https://github.com/slatifi/tmrw/commit/9b569a32d0f66da55325c7302bc404ae55ad52de))
* **web:** update dashboard to include public guideline stats ([b5042a0](https://github.com/slatifi/tmrw/commit/b5042a09781fe611464d61bc12b94db0f73e5539))
* **web:** visibility toggle for guidelines ([3eaeb1b](https://github.com/slatifi/tmrw/commit/3eaeb1b4aaefddb75293c75d3bd7c2f994bee9ca))

### Bug Fixes

* Add fake API key to CI run for testing ([01285ab](https://github.com/slatifi/tmrw/commit/01285ab51fa5765c8813928b52cec8ef07fb7c1d))
* Amend API CI workflow to run prisma generate ([925ad7a](https://github.com/slatifi/tmrw/commit/925ad7a2668e70b55fc822b34f4723ee12fc17f0))
* Amend web ci to include env creation ([d80b8e5](https://github.com/slatifi/tmrw/commit/d80b8e51ed01fe6c173f41ce719dc61d7c22be40))
* **api:** fix symmetric blocking ([502d47c](https://github.com/slatifi/tmrw/commit/502d47ca93e528e5764fdfbb34e5840a46abc969))
* **api:** fix testing setup with cjs setup ([22d0ba1](https://github.com/slatifi/tmrw/commit/22d0ba1bdeb8c6cbb6e6952035dea9993abd26b5))
* **api:** fix tests for interaction controller ([050b122](https://github.com/slatifi/tmrw/commit/050b1223638309b38ca636788a67cb19c4257682))
* **api:** update session passing in interaction controller ([bddfa76](https://github.com/slatifi/tmrw/commit/bddfa76002853c141195116969c09644caf24bb7))
* Change TS configs and Jest module mapper to allow compatibility with Prisma client in testing ([9cfe64b](https://github.com/slatifi/tmrw/commit/9cfe64bd9a09980a71ace9dbcc39e4e7dfd99f48))
* match tsconfig paths in jest module mapper ([eac188c](https://github.com/slatifi/tmrw/commit/eac188c6e6f4eda3edffdf7ec104f239492f4ed4))
* minor stylistic changes ([9115825](https://github.com/slatifi/tmrw/commit/91158252f7bf2da50a3bcf05e34a2588d9a43305))
* Move fake env to jest setup file ([1a8a609](https://github.com/slatifi/tmrw/commit/1a8a6092f3c37b39fb0121bfa234d2ab3f35bbe1))
* Remove .svelte-kit from versioning ([e3c5c85](https://github.com/slatifi/tmrw/commit/e3c5c85076fa4aa79a99dafa055753109ad45986))
* Reorder pnpm install ([34cb219](https://github.com/slatifi/tmrw/commit/34cb2192222139fdb75e9af8778b6d23f7628067))
* update reference in mock provider ([4aaf788](https://github.com/slatifi/tmrw/commit/4aaf7887f7f47149ddb78dfb0ffcecfa780a02a7))
* **web:** include contribution text length in interaction visualisations spacing ([509d2e0](https://github.com/slatifi/tmrw/commit/509d2e02da329744cf4d1c13e432c3faf3fb0e16))
* **web:** lint shadcn badge component ([9360315](https://github.com/slatifi/tmrw/commit/93603155a3563674ec482582c9fad507e9c83625))
* **web:** minor ui improvements and bug fixes ([b586215](https://github.com/slatifi/tmrw/commit/b5862157f0938fbecdde1745462194a8938edbf0))
* **web:** styling and height calc ([76642e8](https://github.com/slatifi/tmrw/commit/76642e8409ebacf539dd9c9944aaef62f54d7a37))
* **web:** typing error with xyflow node type ([ea6efbc](https://github.com/slatifi/tmrw/commit/ea6efbcf72da6bf3da5b51ccea81cefeb8321c61))

### Performance Improvements

* Move playright CI to container env ([8dc53ac](https://github.com/slatifi/tmrw/commit/8dc53acfc8496c0bb8fdc0a01517095ee303069c))
* **proxy:** add caching volume to caddy ([7634ab7](https://github.com/slatifi/tmrw/commit/7634ab72cd2d4d07a3c2d55286ae361755314286))
