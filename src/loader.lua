local function updateDataModelSync(enabled)
    if shared._dataModelSyncEnabled == enabled then return end
    shared._dataModelSyncEnabled = enabled

    if shared._syncJob then task.cancel(shared._syncJob) end
    if not enabled then return end
    
    shared._syncJob = task.spawn(function()
        local HttpService = game:GetService("HttpService")
        while task.wait(10) do
            local function getChildrenTree(inst, depth)
                if depth > 10 then return {} end
                local res = { _type = "Instance", _className = inst.ClassName }
                local s, children = pcall(function() return inst:GetChildren() end)
                if s and children then
                    for _, c in ipairs(children) do
                        res[c.Name] = getChildrenTree(c, depth + 1)
                    end
                end
                
                pcall(function()
                    if inst.ClassName == "Players" then
                        local lp = inst.LocalPlayer
                        if lp then res.LocalPlayer = getChildrenTree(lp, depth + 1) end
                    elseif inst.ClassName == "Player" then
                        local char = inst.Character
                        if char then res.Character = getChildrenTree(char, depth + 1) end
                    end
                end)

                pcall(function()
                    if type(getproperties) == "function" then
                        for k, v in pairs(getproperties(inst)) do
                            if type(k) == "string" and not res[k] then
                                res[k] = { _type = "Property", _valueType = typeof(v) } 
                            end
                        end
                    end
                end)

                return res
            end
            
            local p = {}
            for _, name in ipairs({"Workspace", "Players", "Lighting", "ReplicatedStorage", "CoreGui", "HttpService", "RunService"}) do
                pcall(function() p[name] = getChildrenTree(game:GetService(name), 1) end)
            end

            local s, gameChildren = pcall(function() return game:GetChildren() end)
            if s and gameChildren then
                for _, svc in ipairs(gameChildren) do
                    pcall(function()
                        if not p[svc.ClassName] then
                            p[svc.ClassName] = getChildrenTree(svc, 1)
                        end
                    end)
                end
            end

            local req = (request or http_request or (http and http.request))
            if req then
                pcall(function() 
                    req({
                        Url = "http://127.0.0.1:7900/data",
                        Method = "POST",
                        Headers = { ["Content-Type"] = "application/json" },
                        Body = HttpService:JSONEncode(p)
                    })
                end)
            else
                pcall(function() HttpService:PostAsync("http://127.0.0.1:7900/data", HttpService:JSONEncode(p)) end)
            end
        end
    end)
end

local function applyFpsConfig(cfg)
    pcall(function()
        if setfpscap then
            local cap = 60
            if cfg.instFpsEnabled then
                if cfg.instFpsNoCap then
                    cap = 10000000
                else
                    cap = cfg.instFpsCap or 60
                end
                
                if cfg.instFpsVSync then
                    cap = 0
                end
            end
            setfpscap(cap)
        end

        if setfflag then
            pcall(function() setfflag("FFlagHandleAltEnterFullscreenManually", tostring(not cfg.instFpsLegacyAltEnter)) end)
        end
    end)
end

local function setupConsoleHooks()
    if shared._consoleHooksId == "attached" then return end

    task.spawn(function()
        while true do
            local success, err = pcall(function()
                local is_printing = false
                local function send_to_console(msg)
                    if is_printing then return end
                    is_printing = true
                    pcall(function()
                        if rconsoleprint then rconsoleprint(tostring(msg) .. "\n") end
                        if printconsole then printconsole(tostring(msg), 255, 255, 255) end
                    end)
                    is_printing = false
                end

                local function format_args(...)
                    local args = {...}
                    local str = ""
                    for i, v in ipairs(args) do 
                        str = str .. tostring(v) .. (i < #args and " " or "") 
                    end
                    return str
                end

                if hookfunction then
                    hookfunction(print, function(...)
                        send_to_console(os.date("%H:%M:%S") .. " -- [PRINT] " .. format_args(...))
                    end)
                    hookfunction(warn, function(...)
                        send_to_console(os.date("%H:%M:%S") .. " -- [WARN] " .. format_args(...))
                    end)
                    hookfunction(error, function(...)
                        send_to_console(os.date("%H:%M:%S") .. " -- [ERROR] " .. format_args(...))
                    end)
                else
                    getgenv().print = function(...)
                        send_to_console(os.date("%H:%M:%S") .. " -- [PRINT] " .. format_args(...))
                    end
                    getgenv().warn = function(...)
                        send_to_console(os.date("%H:%M:%S") .. " -- [WARN] " .. format_args(...))
                    end
                    getgenv().error = function(...)
                        send_to_console(os.date("%H:%M:%S") .. " -- [ERROR] " .. format_args(...))
                    end
                end

                local log_service = game:GetService("LogService")
                if shared._logJob then shared._logJob:Disconnect() end
                shared._logJob = log_service.MessageOut:Connect(function(msg, msgType)
                    local t = os.date("%H:%M:%S")
                    if msgType == Enum.MessageType.MessageOutput then
                        send_to_console(t .. " -- [PRINT] " .. msg)
                    elseif msgType == Enum.MessageType.MessageWarning then
                        send_to_console(t .. " -- [WARN] " .. msg)
                    elseif msgType == Enum.MessageType.MessageError then
                        send_to_console(t .. " -- [ERROR] " .. msg)
                    elseif msgType == Enum.MessageType.MessageInfo then
                        send_to_console(t .. " -- [INFO] " .. msg)
                    end
                end)
            end)

            if success then
                shared._consoleHooksId = "attached"
                break
            else
                task.wait(1)
            end
        end
    end)
end

local function applyMiscConfig(cfg)
    pcall(function()
        if cfg.instMiscAntiAFK then
            local Players = game:GetService("Players")
            local VirtualUser = game:GetService("VirtualUser")
            local speaker = Players.LocalPlayer
            
            if speaker then
                if getconnections then
                    for _, connection in pairs(getconnections(speaker.Idled)) do
                        if type(connection) == "table" then
                            if connection["Disable"] then
                                connection["Disable"](connection)
                            elseif connection["Disconnect"] then
                                connection["Disconnect"](connection)
                            end
                        else
                            connection:Disable()
                        end
                    end
                else
                    speaker.Idled:Connect(function()
                        VirtualUser:CaptureController()
                        VirtualUser:ClickButton2(Vector2.new())
                    end)
                end
            end
        end
    end)
end

getgenv().SynapseUILoader = function(cfg)
    setupConsoleHooks()

    if type(cfg) == "table" then
        if cfg.dataModelSync ~= nil then
            updateDataModelSync(cfg.dataModelSync)
        end
                if cfg.instMiscAntiAFK ~= nil then
            applyMiscConfig(cfg)
        end
        if cfg.instFpsEnabled ~= nil then
            applyFpsConfig(cfg)
        end
    end
end
