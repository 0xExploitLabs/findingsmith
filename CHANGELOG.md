# Changelog

## [1.0.2](https://github.com/0xExploitLabs/findingsmith/compare/v1.0.1...v1.0.2) (2026-12-29)


### Bug fixes

* **site:** page descriptions fit in a search result without being cut ([fbe46f3](https://github.com/0xExploitLabs/findingsmith/commit/fbe46f3f5d333351648f1125c69be45415908c5a))

## [1.0.1](https://github.com/0xExploitLabs/findingsmith/compare/v1.0.0...v1.0.1) (2026-12-23)


### Bug fixes

* **site:** search engines, AI assistants and MCP registries are told about the MCP server ([91410d4](https://github.com/0xExploitLabs/findingsmith/commit/91410d496bbef2b6970860d510c8a6831178370a))

## [1.0.0](https://github.com/0xExploitLabs/findingsmith/compare/v0.3.0...v1.0.0) (2026-12-23)


### Features

* **app:** a report never loads an image from another address, so nobody learns that it was opened ([b22d167](https://github.com/0xExploitLabs/findingsmith/commit/b22d167ec6c676aee378e1b4237c6ed1c64489d5))

## [0.3.0](https://github.com/0xExploitLabs/findingsmith/compare/v0.2.0...v0.3.0) (2026-12-23)


### Features

* **app:** served by the local server, the app keeps its projects there and shows what an agent writes at once ([1cea8d4](https://github.com/0xExploitLabs/findingsmith/commit/1cea8d4dd9bb8aa30bd22b51b487a981337c4467))
* **app:** the tab follows an agent and shows its text being typed ([eb66a1c](https://github.com/0xExploitLabs/findingsmith/commit/eb66a1cd60d0479daca8e73ebacd2a2dd002d5e3))
* **local:** the browser keeps the local server's secret as a key that cannot be read ([c30cc45](https://github.com/0xExploitLabs/findingsmith/commit/c30cc453e74f88bf86c18fb540be2e124b7d521d))
* **mcp:** a local server keeps reports on disk, and an agent creates one and adds findings through MCP ([b010236](https://github.com/0xExploitLabs/findingsmith/commit/b010236c892d43f675711df23fcf7e40a1b19513))
* **mcp:** an agent writes a finding one section at a time, and the tabs hear each step ([1ef076e](https://github.com/0xExploitLabs/findingsmith/commit/1ef076e3ea8caba6ee06a7c0f5d752bd97bd355a))
* **site:** a page of steps with which any AI agent adds the Findingsmith MCP server ([d70c3c0](https://github.com/0xExploitLabs/findingsmith/commit/d70c3c0015fd71eee0ba35b652dfac00ea243d55))
* **site:** a pill that copies the setup prompt for an AI agent, in the hero and under the project list ([1aa89ab](https://github.com/0xExploitLabs/findingsmith/commit/1aa89ab621ca931b463d8e9f985f1fb998815e74))
* **site:** the bar is one box again, on every page of the site, and stays while the page is read ([f3777db](https://github.com/0xExploitLabs/findingsmith/commit/f3777db54b3290e8b60960ade971ce02a62b0eda))
* **site:** the questions cover AI agents and headings, and every privacy claim holds with an agent too ([2e86185](https://github.com/0xExploitLabs/findingsmith/commit/2e861856639c9d44ca90e1c4412c2bd0615a165e))
* **site:** the setup page starts the newest version, and starts without a network ([60c6ca5](https://github.com/0xExploitLabs/findingsmith/commit/60c6ca57a44886d23bc6b38890c6251cb7e99851))
* **site:** the setup page starts the package under its npm name, @0xexploitlabs/findingsmith ([3663d53](https://github.com/0xExploitLabs/findingsmith/commit/3663d53d3895fdc757613ab15b5d911a264c3adc))
* **site:** the setup pill shows the marks of Claude, Codex and Cursor in their own colours ([bedb42d](https://github.com/0xExploitLabs/findingsmith/commit/bedb42d29c2a3467c053fbbb3190e274c6ee7ca1))
* **site:** the website sends a content security policy, and cannot be shown inside another site ([2a6a5eb](https://github.com/0xExploitLabs/findingsmith/commit/2a6a5eb0f42a78d094c57e7d9e4b8bbfad19c853))


### Bug fixes

* **app:** a key pressed as an agent's text arrives, and text taken out during a save, do not undo the other ([62d7128](https://github.com/0xExploitLabs/findingsmith/commit/62d712856a139446b524bc60ba8555901c985d19))
* **app:** a project file made to do harm cannot run a script, contact anybody or lock the tester out ([a6f9909](https://github.com/0xExploitLabs/findingsmith/commit/a6f990984c36fc367c3c62cadd6260f458dc57a8))
* **app:** a project is not copied without the findings that cannot be read ([1ebd099](https://github.com/0xExploitLabs/findingsmith/commit/1ebd099422ce7833db4c6a18197673d899e2d4f1))
* **app:** a report opened again, exported or duplicated has the edit made just before ([17ed4f3](https://github.com/0xExploitLabs/findingsmith/commit/17ed4f30648ec99fddea5e7333ef736c05a4fdd6))
* **app:** an asset that is being typed stays as it is when an agent writes ([fbab1f1](https://github.com/0xExploitLabs/findingsmith/commit/fbab1f194b20744f0419c92a5fc1e386f6b584bb))
* **app:** the command to start it names the npm package ([11e9898](https://github.com/0xExploitLabs/findingsmith/commit/11e989863dc3c8015d92ac247d88ad852bd57eab))
* **app:** the footer says where local mode stores the reports ([6aa5080](https://github.com/0xExploitLabs/findingsmith/commit/6aa5080506c8e87a16c7e7a738faf528e1499bc8))
* **editor:** text that arrives leaves the cursor, the selection and the scroll position alone ([379f914](https://github.com/0xExploitLabs/findingsmith/commit/379f914bf189afc85dea9aceb18347e6bcf5ef3c))
* **local:** a file that another program holds for a moment on Windows is waited for, not taken for unreadable ([f7ef406](https://github.com/0xExploitLabs/findingsmith/commit/f7ef406978204fd9aa3ac36f7abd9782b7486c30))
* **local:** a save joins what an agent wrote meanwhile instead of removing it ([15395be](https://github.com/0xExploitLabs/findingsmith/commit/15395bec83c3257f0009ae834ff3b4c4f55506cc))
* **local:** a server found while it starts is used with its own secret, not the last one's ([1bbe0ef](https://github.com/0xExploitLabs/findingsmith/commit/1bbe0efedcfb171cecea1ca4b965c5099a170c1e))
* **local:** an unread number, an edit from before the clock was set back and a comment are not lost ([6310c98](https://github.com/0xExploitLabs/findingsmith/commit/6310c98822cdc2ea9dd19504cf48fe6646dd5760))
* **local:** the address that lets a tab in is not in the process list ([499814f](https://github.com/0xExploitLabs/findingsmith/commit/499814fb8e14c63b17f71f09b02f7c9570b4072b))
* **local:** the lock of a start is read with the same patience on Windows ([d6ed8d4](https://github.com/0xExploitLabs/findingsmith/commit/d6ed8d4e9d286e78adae2f46486a8371c58b3a4f))
* **local:** the server proves itself before a tab sends anything, and there is only ever one ([5276ef5](https://github.com/0xExploitLabs/findingsmith/commit/5276ef5944167cf830acfae49e422e4b8ce4a92b))
* **local:** unsaved edits are kept for each tab, and until their own data folder is back ([48b69dd](https://github.com/0xExploitLabs/findingsmith/commit/48b69dd7df087336b8a553e7cee2d92ce671a285))
* **markdown:** a closed code block that shows a heading and a fence stays whole ([879cafb](https://github.com/0xExploitLabs/findingsmith/commit/879cafb20174538f3712740e85c43144d367f349))
* **markdown:** a fence with a later block, code within a line and an underscore are read as the report reads them ([737a686](https://github.com/0xExploitLabs/findingsmith/commit/737a6862cb794e7aefa66bac19b415e9194e07ea))
* **mcp:** an agent writes only in the finding it was given under that ID ([3036ae5](https://github.com/0xExploitLabs/findingsmith/commit/3036ae59621f0bc2353ea06181fb788071257ecf))
* **mcp:** calls sent together after the IDs changed all mean the IDs they were sent with ([94ab10d](https://github.com/0xExploitLabs/findingsmith/commit/94ab10ddb1220057bd888e2208c3f48c5b8d9b21))
* **mcp:** stopping waits for the server's process, so a newer one never starts beside its last writes ([036fb14](https://github.com/0xExploitLabs/findingsmith/commit/036fb14b2d5855d209cbaedd92ce21b40dab21b0))
* **mcp:** text that the report would not print as one section is refused, and the agent is told how to write it ([7ccdf5c](https://github.com/0xExploitLabs/findingsmith/commit/7ccdf5cdfc92aaa201e0d1f019c6b69ecbb99232))
* **pdf:** a note that Markdown hides stays hidden, and a line of many markers keeps every one ([061b36f](https://github.com/0xExploitLabs/findingsmith/commit/061b36ff3f24d043a96f281afaa4555eb8f1b1df))
* **pdf:** references and what they lead to are printed, and only web and mail links can be followed ([07892b2](https://github.com/0xExploitLabs/findingsmith/commit/07892b2b83afa1fd8cd006cd25c8d78b63a13826))
* **site:** the focus ring of the setup prompt is whole in its dialog ([ea14524](https://github.com/0xExploitLabs/findingsmith/commit/ea145240682fde070b1f0b839591949f3a5be75b))
* **site:** the footer says where reports are in words that hold on the website and on this computer ([0108050](https://github.com/0xExploitLabs/findingsmith/commit/01080502e9b020e402ed08034fba147fedea283e))
* **site:** the setup prompt copied in the local app names the public site's page ([d823368](https://github.com/0xExploitLabs/findingsmith/commit/d8233681d33ddd006168db2d18ba0e3eb66d8992))

## [0.2.0](https://github.com/0xExploitLabs/findingsmith/compare/v0.1.0...v0.2.0) (2026-12-22)


### Features

* **domain:** a finding's readiness as a checklist, and the next report version ([b80a986](https://github.com/0xExploitLabs/findingsmith/commit/b80a9863ccaeda0e5d2a2355cdb44a011ac2d119))
* **editors:** the write-up under the title, its details in the rail ([c8301f3](https://github.com/0xExploitLabs/findingsmith/commit/c8301f300bc445e0b2194b376830a21dc143d595))
* **finding:** a platform-style write-up, and every method an endpoint answers to ([ec6acbf](https://github.com/0xExploitLabs/findingsmith/commit/ec6acbf60bbf08ff1d274bfc38e53c0a0e620d5f))
* **finding:** details are one property list, with no readiness group and no floating outline ([f3015af](https://github.com/0xExploitLabs/findingsmith/commit/f3015afe9d4cac8a1f0b9c9f77b95d5175b07fd1))
* **finding:** one missing thing is a button that goes straight to its field ([967e6ea](https://github.com/0xExploitLabs/findingsmith/commit/967e6ea93816aefb76db18395007e1abfe6fa3d7))
* **findings:** an undone delete survives reloads and keeps the finding's ID and place ([108596d](https://github.com/0xExploitLabs/findingsmith/commit/108596dbee7225a69cb88e0d607d4d298550c260))
* **findings:** findings are deleted several at once, with one undo ([bf4dc8e](https://github.com/0xExploitLabs/findingsmith/commit/bf4dc8ec09e5b2b5f69a70c46775be19104ba7f2))
* **finding:** the CVSS row shows the version and score, then the vector by metric group ([a652d59](https://github.com/0xExploitLabs/findingsmith/commit/a652d591563afadcea6d86257163523df6bfa605))
* **home:** a calmer hero with one message ([4a9c82e](https://github.com/0xExploitLabs/findingsmith/commit/4a9c82ed4f1afaadbdceb0d78e2cd8b5e02b97ac))
* **home:** an authored hero entrance and section motion with GSAP, hover pixel corners back on the cards, and clearer buttons in dark ([a0227ff](https://github.com/0xExploitLabs/findingsmith/commit/a0227ff1f8c2256ba35fb18f3542985066b950f0))
* **home:** the hero's app is a live demo that plays by itself and can be taken over ([b300664](https://github.com/0xExploitLabs/findingsmith/commit/b300664594c0d8976b856769933d0032cbdb394d))
* **landing:** description and link preview picture match the new page ([eab516c](https://github.com/0xExploitLabs/findingsmith/commit/eab516caa267c89deb6726c88aad09cf567342f5))
* **landing:** rebuild the page around the product, with native scrolling ([eded68e](https://github.com/0xExploitLabs/findingsmith/commit/eded68e3ff044875267d0376b8cd0f6415b5c5d6))
* **landing:** the finding editor under the hero, and in the tour ([c6a618d](https://github.com/0xExploitLabs/findingsmith/commit/c6a618dac4b0030555ecd4264fb6a31b6bd627d6))
* **library:** custom entries in their own store, search and filters ([78af872](https://github.com/0xExploitLabs/findingsmith/commit/78af872035e22e293bb4365011933ed888ac2e35))
* **library:** engagement types and 51 findings for network, AD, cloud, API and mobile tests ([e5f8364](https://github.com/0xExploitLabs/findingsmith/commit/e5f8364eb393e6fa15deffa1fcf2b0ad8ff3a2b5))
* **library:** picker with tabs, filters, multi-select and save-back from a finding ([cfcb9cf](https://github.com/0xExploitLabs/findingsmith/commit/cfcb9cf6ec6e7dcb4338637d691e99301016716b))
* **library:** weak password reset tokens entry ([77a7381](https://github.com/0xExploitLabs/findingsmith/commit/77a7381ce62bb5c8bdc50760c1a1c101cf109775))
* **overview:** findings to filter and open, projects as rows, and the outline as one list ([796c13c](https://github.com/0xExploitLabs/findingsmith/commit/796c13c6fb2371c465e25922256115b163da5553))
* **pdf:** one type scale, real italics and colours that read ([1be0376](https://github.com/0xExploitLabs/findingsmith/commit/1be037659f1728ee3e6f79525c3e3454e38ce0c7))
* **pdf:** repeated table heads, page x of y, contents with severity, one property table ([ffba4ad](https://github.com/0xExploitLabs/findingsmith/commit/ffba4ad1c1c886fa7e746ff5dd7d89bf4bf699c6))
* **report:** a preview that keeps its page, with zoom, checks first and design second ([87569fc](https://github.com/0xExploitLabs/findingsmith/commit/87569fc546df38e409c187dcdfe4444023cfafe5))
* **report:** affected assets, stable finding IDs and a document properties page ([f9d081e](https://github.com/0xExploitLabs/findingsmith/commit/f9d081e5a4e494418169e9cf9e586f79779bc41b))
* **report:** checks for every particular, leftovers and examples, each focusing its fix ([382c918](https://github.com/0xExploitLabs/findingsmith/commit/382c9187a21a92b23d024be02d9802547bd46d2e))
* **scroll:** the eased wheel can be held still while something covers the page ([739b0e5](https://github.com/0xExploitLabs/findingsmith/commit/739b0e5b97cea193a566a778f114fc4e0f474c22))
* **site:** one header bar that marks the part being read, and Lenis eases the wheel on GSAP's ticker ([eef5385](https://github.com/0xExploitLabs/findingsmith/commit/eef5385a07e03f6663b893f9e5477011db8ddd2f))
* **site:** the bar is one solid capsule with the page's parts as a group of their own, and a full-screen menu on a phone ([188b85f](https://github.com/0xExploitLabs/findingsmith/commit/188b85f3e8f7ac1f6780d27826fa807dca446cd5))
* **site:** the bar is three solid pieces, and its phone menu a sheet of the field's blue ([dd467f9](https://github.com/0xExploitLabs/findingsmith/commit/dd467f9e2e7e76bf7a2da2058e28e731c6afe2c0))
* **site:** the header sits on the page's grid, and the comparison marks its own column ([38232c7](https://github.com/0xExploitLabs/findingsmith/commit/38232c732c772370504ec097ba56f7a0d4fcae1c))
* **site:** the keyboard can skip the header, and the bar's corners follow its buttons ([104474e](https://github.com/0xExploitLabs/findingsmith/commit/104474e89bf68bf5a0838a4078cbe09844eb4f01))
* **site:** the landing page is built into the HTML, with pages for the comparison, library, CVSS and questions ([9b375ff](https://github.com/0xExploitLabs/findingsmith/commit/9b375ffb5ed173ce24e3be992e877b189be3604c))
* **theme:** dark mode is sky blue, and faint text reads in both themes ([ad9eaed](https://github.com/0xExploitLabs/findingsmith/commit/ad9eaedd84d7692b0e02c4e5905cc3bd5659d666))
* **theme:** one sky blue tab icon for both themes ([b83079f](https://github.com/0xExploitLabs/findingsmith/commit/b83079fc8a093554a5463d5e83a412f0fcf681b9))
* **ui:** rail groups no longer fold, and a value is the control that changes it ([e0e67a1](https://github.com/0xExploitLabs/findingsmith/commit/e0e67a1d4eb6cdefdfbfab37f6970f18dc55ad1d))
* **workspace:** quiet pro tool shell, sidebar and overview ([34f0ef7](https://github.com/0xExploitLabs/findingsmith/commit/34f0ef7c6b53e28782561a22b4909c0eaa633668))


### Bug fixes

* **app:** what the walk turned up: marks, check wording, contrast and menus ([9230a0c](https://github.com/0xExploitLabs/findingsmith/commit/9230a0cbf7d9dbbff76781ae97cf50b239e1fd2c))
* **cloud:** a divider ends in a solid edge with no line at its section, and the hero's cloud gathers once on entry ([d15426d](https://github.com/0xExploitLabs/findingsmith/commit/d15426d480530da3ceeb07dd8ee811ffe232151b))
* **data:** a project open in two tabs stays the same in both, and neither saves an old copy ([21c7bb7](https://github.com/0xExploitLabs/findingsmith/commit/21c7bb76bc7adc7edefd253798979efabb1dc9ed))
* **data:** an edit made just before a reload or a closed tab is kept ([619e11c](https://github.com/0xExploitLabs/findingsmith/commit/619e11c371ab2d8b46fa47db449420f43cd91f8e))
* **editor:** a check that points at text in a table selects the cell that holds it ([3edb619](https://github.com/0xExploitLabs/findingsmith/commit/3edb6197445f931a329fa79d0ff720d908d6ccdb))
* **editor:** a table cell shows its Markdown as the text around it does ([ad1e6e4](https://github.com/0xExploitLabs/findingsmith/commit/ad1e6e4c51745336c8cd86ba16f656992851012d))
* **editor:** Backspace and Delete never eat into a table, code block, image or rule from outside it ([5b2d6f6](https://github.com/0xExploitLabs/findingsmith/commit/5b2d6f6617b834d8e2c20eda029de66b01852adf))
* **editor:** Replace reaches text in a table, and Delete leaves code that looks like a quote alone ([797dfe2](https://github.com/0xExploitLabs/findingsmith/commit/797dfe207b7e21a1f23989f5375401ee1babb04b))
* **finding:** removing CVSS can be undone, its error says what is wrong, and the title keeps its lines when the window narrows ([a4fccdf](https://github.com/0xExploitLabs/findingsmith/commit/a4fccdf3a56e1d1e17530db7ded5ba366a1cc4ad))
* **finding:** the CVSS field shows its example while it is focused and empty ([42be075](https://github.com/0xExploitLabs/findingsmith/commit/42be075f5f8741da25ea649c9ebd549d35d77b04))
* **home:** the app in the hero is solid at once as it rises, so the cloud never shows through it ([042e886](https://github.com/0xExploitLabs/findingsmith/commit/042e886cc776fe857ff872075a2b8dce449a8664))
* **home:** the cloud hero and its swapping headline return ([7e4b1b0](https://github.com/0xExploitLabs/findingsmith/commit/7e4b1b0a9062e699ce866796e119c01b5a48856b))
* **home:** the cloud measures its clearing from the same origin as itself, so the words stay clear wherever the hero sits ([e30ebc3](https://github.com/0xExploitLabs/findingsmith/commit/e30ebc3d5f0940fb1b91fbd8b1c9d6ea9f15891a))
* **home:** the comparison shows all three columns on a phone, and the keyboard no longer stops on it while its rows arrive ([d2ffa56](https://github.com/0xExploitLabs/findingsmith/commit/d2ffa56b03cfd47e359c4a84586e5a4b6510f43f))
* **home:** the pixel corner answers only a pointer that can hover, and its unused bottom variant is gone ([c44e3c2](https://github.com/0xExploitLabs/findingsmith/commit/c44e3c29878f55f7431722050009e7ac3ebc649b))
* **home:** the pixel corner fades in and eases out, and cards lean only under a fine pointer ([16fe588](https://github.com/0xExploitLabs/findingsmith/commit/16fe588d0e9f06f56112fb5a01351ad980680e75))
* **home:** the severity section shows the real CVSS calculator instead of an empty frame ([f0f8767](https://github.com/0xExploitLabs/findingsmith/commit/f0f8767c7d7ab0d0a91ff69dabaa3e3e0ce212f6))
* **landing:** soft edge on the report run, even steps ([80d2811](https://github.com/0xExploitLabs/findingsmith/commit/80d281108aab405a7b5d58ba0e830a1558c2fad4))
* **landing:** the editor picture marks a ready finding as the app does ([275458b](https://github.com/0xExploitLabs/findingsmith/commit/275458bbbb66df3552ccd8043c93441ef5ad61c1))
* **library:** the library opens at once and its entries follow ([c18ce22](https://github.com/0xExploitLabs/findingsmith/commit/c18ce227ce45d04e0aff5665e92cdc790530a07b))
* **projects:** the title's buttons wait for the list to load instead of showing and then hiding on an empty one ([2d9cdd5](https://github.com/0xExploitLabs/findingsmith/commit/2d9cdd515a747dbfee29ca7e6e9c48b09dffaee0))
* **report:** the preview keeps to its column at 1024, the file name shows from 1280 ([604155c](https://github.com/0xExploitLabs/findingsmith/commit/604155cd5e6b770ee386520d6fb548ada395b5eb))
* **site:** a link followed just as the page finishes loading reaches its part instead of stopping short ([7d3df0a](https://github.com/0xExploitLabs/findingsmith/commit/7d3df0a8ee7af5186138c22ab5f05fa296d30dcd))
* **site:** a scroll key or the scrollbar takes the page over from a glide in flight ([0e44d1e](https://github.com/0xExploitLabs/findingsmith/commit/0e44d1e5f6f16d9a1562e0e2c74c96793137335f))
* **site:** focus in the header no longer scrolls the page, the keyboard scrolls it without a click first, and a link followed from the keyboard jumps ([78e0aa4](https://github.com/0xExploitLabs/findingsmith/commit/78e0aa42fbf0a7b7009477a333819a679cc5cdea))
* **theme:** the chosen theme is kept at the click, not when its cross-fade begins, so a reload in between opens in it ([71badb1](https://github.com/0xExploitLabs/findingsmith/commit/71badb1f761b82fb7d02b5501284f052ada20689))
* **ui:** an open menu keeps its highlight when the page behind it redraws ([1e5f698](https://github.com/0xExploitLabs/findingsmith/commit/1e5f698a3054feb1e0d21e7a104b9c1389449797))
* **ui:** labels and toasts fit small screens, and motion starts where it belongs ([db2b7f1](https://github.com/0xExploitLabs/findingsmith/commit/db2b7f1efdff200bed77edc2e47be81ca84d3bca))
* **ui:** menus fade in place again, so a quick click lands ([376d537](https://github.com/0xExploitLabs/findingsmith/commit/376d5371c15de4c4ecde714df5ba25a2c335c75e))
* **ui:** storage, names for screen readers and narrow phones, from a sweep of every screen ([9fb7d7b](https://github.com/0xExploitLabs/findingsmith/commit/9fb7d7b74679fcdbc3c974adbe8b77bb3ec93694))
* **ui:** text fields and rail values show their focus ring ([394eec9](https://github.com/0xExploitLabs/findingsmith/commit/394eec9998fe176c0eef32d9cc2d7713219a50a6))


### Performance

* **library:** the library's entries load when the library opens, not with the project ([0d24d51](https://github.com/0xExploitLabs/findingsmith/commit/0d24d5111572c0cab10a8d1751c222d94e36157b))
