# LexiLearn 部署说明

> 本文件记录 LexiLearn 的「本地打包 → 手工上传 → 服务器操作」发布流程。
> 每次需要上传发布时，按本文档的「更新部署」章节执行即可。

## 部署模式

- **方式**：本地打包 + 手工上传 + 服务器操作（不使用 CI/CD 自动化）
- **访问地址**：`https://lexilearn.cloud/lx_vibe/`
- **技术栈**：纯前端 Vite + React 静态应用，无后端，服务器只需托管构建产物

## 服务器信息

| 项目 | 值 |
|------|-----|
| 服务器 | VM-0-17-centos（CentOS） |
| Web 服务 | Caddy（监听 80/443，自动管理 HTTPS） |
| Caddy 配置 | `/etc/caddy/Caddyfile` |
| 站点根目录 | `/var/www/lexilearn/lx_vibe/` |
| 上传暂存目录 | `/root/dist/` |
| 现有应用 | `lexilearn.cloud` 根域反代 `localhost:3000`，不受影响 |

## 关键配置

### Vite base 路径

`vite.config.ts` 中已设置：

```ts
base: '/lx_vibe/'
```

**必须保留**：构建产物的资源引用带 `/lx_vibe/` 前缀，否则子路径部署下资源 404。

### Caddyfile 路由（已配置）

```caddyfile
lexilearn.cloud {
    # 现有应用：Node 服务，保持不变
    reverse_proxy localhost:3000

    # LexiLearn 静态站点（/lx_vibe/ 子路径）
    handle_path /lx_vibe/* {
        root * /var/www/lexilearn/lx_vibe
        file_server
    }
}
```

`handle_path` 会剥离 `/lx_vibe` 前缀后交给 `file_server`，不影响根域反代。

## 首次部署（已完成）

1. 本地构建：`npm run build`
2. 上传：`scp -r .\dist\* root@服务器IP:/root/dist/`
3. 服务器：`sudo mkdir -p /var/www/lexilearn/lx_vibe && sudo cp -r /root/dist/. /var/www/lexilearn/lx_vibe/`
4. 配置 Caddy 路由（见上文）
5. 服务器：`sudo caddy reload --config /etc/caddy/Caddyfile`

## 更新部署（每次发布执行）

1. **本地构建**：

   ```powershell
   npm run build
   ```

2. **上传到服务器**（覆盖暂存目录）：

   ```powershell
   scp -r .\dist\* root@服务器IP:/root/dist/
   ```

3. **服务器操作**（SSH 登录后依次执行）：

   ```bash
   sudo cp -r /root/dist/. /var/www/lexilearn/lx_vibe/
   sudo caddy reload --config /etc/caddy/Caddyfile
   ```

4. **验证**：浏览器打开 `https://lexilearn.cloud/lx_vibe/`，确认页面正常。

## 注意事项

- **HTTPS 必须**：语音识别（SpeechRecognition）与麦克风要求安全上下文，Caddy 已自动管理证书，不要用 http 访问。
- **base 路径不能改**：除非更换部署子路径，需同步修改 `vite.config.ts` 的 `base` 和 Caddyfile 的 `handle_path`。
- **现有应用不动**：Caddyfile 里 `reverse_proxy localhost:3000` 保持原样，不要改动。
- **不提交 deploy 脚本**：`deploy.ps1` 按约定只保留本地，不推送到 GitHub。

## 自动化脚本（可选）

`deploy.ps1` 已实现上述流程的自动化（构建 → 打包 tar → 上传 → 服务器解压 → 重载），使用方式：

```powershell
.\deploy.ps1 -Server "root@服务器IP" -RemoteDir "/var/www/lexilearn/lx_vibe"
```

> 注意：当前 Caddy 流程是「cp + reload」，脚本中是「解压 + reload」，两者最终效果一致；若使用脚本请按实际服务器情况调整。
