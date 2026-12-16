# product-drops

Each folder here is one product sent from the chat: its photos (`1.jpg`, `2.jpg`, … in page order) and
`info.json` (`title`, `description`, `price`, `oldPrice`, `cost`, all optional except the photos).
Optional quantity offers: `"packs": [{"qty": 1, "price": 99}, {"qty": 3, "price": 229, "best": true}]`
(the price is for all the pieces; `best` is selected first).

When the shop starts (after each update), every new folder becomes one card in the CMS «الوارد» (inbox),
once, with its photos already uploaded. The owner checks it and taps «زيد للمتجر».
