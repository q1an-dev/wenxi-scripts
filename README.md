# 酒馆脚本

- phone-extension.js · Line小手机新功能扩展-三改自春山慕
- apple-music.js · Apple music-三改自春山慕

小手机来源为春山慕二改柏柏小手机。原版加载器仍引用 [Chunshanmu/line-phone](https://github.com/Chunshanmu/line-phone)。

## 可选头像库
扩展不预装角色、头像或表情包。仅在当前主世界书配置 LINE手机-头像库 时启用。条目内容为 JSON，初始值为 `{"name":"","avatars":[]}`。name 填角色全名，avatars 中每项含 label 和 url (HTTPS)。微信需在 LINE手机-联系人与群聊 给该角色配置独有的初始头像地址。私信与音乐使用各自原有外观作为默认值。
在角色提示中列出可选标签。角色需要换头像时单独一行输出 `<!--avatar:标签-->`，恢复默认用 `<!--avatar:default-->`。仅当前对话的角色消息有效，保留原始 HTML 注释。仅改变手机内显示，不覆盖联系人。禁用时移除头像库并刷新。
