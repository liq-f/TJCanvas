// 主逻辑入口文件
//2018-09-11 :by txs  登录页签切换  start
function switchAuthTab(view,auchCode){

    clearErrorMsg();

    console.log('view:', view);

    /*
        view（认证方式）：
            1: 用户名密码
            2:
            3: otp
            4: 短信验证码
            10: e账通扫描二维码
            11: 钉钉二维码
            12: 微信二维码
            20: 第三方APP二维码
    */

    //1.切换tab图标状态
    $("li[id^='tabView']").removeClass("dq");
    // $("#tabView*").removeClass("dq");
    //$("#tabView"+view).addClass("dq");
    $("#tabView"+auchCode).addClass("dq");

    //2.切换登录页面的内容
    $("div[id^='tab'][id$='Con']").removeAttr("style");
    $( "#tab" + view+ "Con").show();

    //3.给相应的登录form赋值:认证链code
    $( "#spAuthChainCode" + view).val(auchCode);

    //4.显示二维码
    if(view == 10){
        generateEpassQr(false);
    }else if(view ==11){//5.显示钉钉二维码
        generateDingDingQr(false);
    }else if(view ==12){ //6.显示微信二维码
        generateWeChatQr(false);
        $("#refreashWechatQrCodeBtn").bind("click", function () {
            // window.location.reload();
            generateWeChatQr(false);
        });
    }else if(view ==20){//5.显示第三方APP二维码
        generateThirdAppQr(false);
        $("#refreashThirdAppQrCodeBtn").bind("click", function () {
            // window.location.reload();
            generateThirdAppQr(false);
        });
    }
    var is_mobi = navigator.userAgent.toLowerCase().match(/(ipod|ipad|iphone|android|coolpad|mmp|smartphone|midp|wap|xoom|symbian|j2me|blackberry|wince)/i) != null;
    if(!is_mobi) {
      // 一直显示二维码
      $( "#tab12Con").show();
    }
    
}

var tabFromId = "authen1Form";
var loginType = "1";
var methodPath = "";

// tab切换认证方式，设置当前的登录类型以及当前要提交的form表单id；
function switch_tab(id) {
    if (id == 'authen1Form') {
        loginType = "1";
        tabFromId = "authen1Form";
    }
    if (id == 'ad') {
        loginType = "1";
        tabFromId = "authenadForm";
    }
    if (id == 'WorkWechat') {
        loginType = "1";
        tabFromId = "WorkWechatForm";
    }
    if (id == 'QQ') {
        loginType = "1";
        tabFromId = "qqForm";
        return;
    }
    if (id == 'wyFace') {
        loginType = "1";
        tabFromId = "wyFaceForm";
        return;
    }
    if (id == 'dingding') {
        loginType = "1";
        tabFromId = "authendingdingForm";
    }

    //2018-09-03 by txs: 修改二级OTP登录验证 start
    if (id == 'authen21Form') {
        loginType = "1";
        tabFromId = "authen21Form";
    }
    //2018-09-03 by txs: 修改二级OTP登录验证 end

    //2018-10-15 by txs: 修改证书认证 satrt
    if (id == 'authen2Form1') {
        loginType = "2";
        tabFromId = "authen2Form1";
    }
    if (id == 'authen22Form') {
        loginType = "2";
        tabFromId = "authen22Form";
    }
    //2018-10-15 by txs: 修改证书认证 end
    if (id == 'authen31Form') {
        loginType = "3";
        tabFromId = "authen31Form";
    }
    //2018-09-03 by txs: 修改二级OTP登录验证 start
    if (id == 'authen3Form') {
        loginType = "3";
        tabFromId = "authen3Form";
    }
    //2018-09-03 by txs: 修改二级OTP登录验证 end

    //2018-09-03 by txs: 修改短信二级登录验证 start
    if (id == 'authen4Form') {
        loginType = "4";
        tabFromId = "authen4Form";
    }
    //2018-09-03 by txs: 修改短信一级登录验证 start
    if (id == 'authen4Form1') {
        loginType = "4";
        tabFromId = "authen4Form1";
    }
    //2018-09-03 by txs: 修改短信一级登录验证 end

    if (id == 'authen5Form') {
        loginType = "5";
        tabFromId = "authen5Form";
    }
    if (id == 'authen10Form') {
        loginType = "10";
        tabFromId = "authen10Form";
    }
    if (id == 'authen11Form') {
        loginType = "11";
        tabFromId = "authen11Form";
    }
    if (id == 'authen12Form') {
        loginType = "12";
        tabFromId = "authen12Form";
    }
    if (id == 'authen13Form') {
        loginType = "13";
        tabFromId = "authen13Form";
    }
    if (id == 'authen14Form') {
        loginType = "14";
        tabFromId = "authen14Form";
    }
    if (id == 'authen16Form1') {
        loginType = "16";
        tabFromId = "authen16Form1";
    }
    if (id == 'authen17Form1') {
        loginType = "17";
        tabFromId = "authen17Form1";
    }
    if (id == 'authen18Form1') {
        loginType = "18";
        tabFromId = "authen18Form1";
    }
    if (id == 'authen19Form1') {
        loginType = "19";
        tabFromId = "authen19Form1";
    }
    if (id == 'authen20Form') {
        loginType = "20";
        tabFromId = "authen20Form";
    }
    if (id == 'authen21Form') {
        loginType = "21";
        tabFromId = "authen21Form";
    }

    // console.log('loginType', loginType);
    // console.log('tabFromId', tabFromId);
}

function saveupForm() {
    if (loginType == 5) {
        //针对u+p+cert情况增加一些前置处理
        var loginname = $("#fs5_username").val();
        if (typeof(checkCert) == "function") {
            checkCert({
                loginname: loginname, success: function (x_cert1) {
                    x_cert = x_cert1;
                    doSubmit("j_username");
                }
            });
            return;
        }
    }
    doSubmit("j_username");
}
//动态显示验证码
function verCodeDisplay(path, usernameInputId, authMethodInputId, yzmBarId, asyncParam, currentCheckcodeInputID) {
    // 首次加载页面时，path、usernameInputId等值为''
    if (path != '' && usernameInputId != '' && authMethodInputId != '' && yzmBarId != ''
        && ($("#" + usernameInputId).val()) != G_MAIN_USERNAME_TIP && ($("#" + usernameInputId).val()) != '') {

        $.ajax({
            type: "POST",
            url: path + "/displayVerificationCode.do",
            async: asyncParam,
            data: {
                j_username: $("#" + usernameInputId).val(),
                j_authMethodID: authMethodInputId,
                spAuthChainCode: $("#spAuthChainCode"+authMethodInputId).val()
            },
            success: function (result) {
                if (result == "true") { // result =="true"，需要显示验证码
                    // console.log('authMethodInputId::', authMethodInputId);
                    $("#" + yzmBarId).css('display', 'block');
                    if ($("#j_checkcodeImgCode" + authMethodInputId)[0].src.indexOf("Kaptcha.jpg") == -1) {
                        updateCheckCodeImg("j_checkcodeImgCode" + authMethodInputId);
                    }
                    if(authMethodInputId==4 && $("#j_checkcodeImgCode" + authMethodInputId+"1")[0].src.indexOf("Kaptcha.jpg") == -1){
                        updateCheckCodeImg("j_checkcodeImgCode" + authMethodInputId+"1");
                    }

                    if (currentCheckcodeInputID != undefined) {
                        $("#" + currentCheckcodeInputID).focus();
                        $("#" + currentCheckcodeInputID).val(I18NMessage.loginCheckCodeTip);
                        $("#" + usernameInputId).css("color", "#333333");
                    }
                } else {
                    $("#" + yzmBarId).css('display', 'none');
                    var temps = $("#" + yzmBarId).find("input[type='text']");
                    //验证码不显示的时候，让提示验证码的错误信息也不显示
                    if (temps.length != 0) {
                        clearMsg(temps[0]);
                        $("#" + temps[0].id).val(I18NMessage.loginCheckCodeTip);
                        $("#" + temps[0].id).css("color", "#cccccc")
                    }
                }
            }
        });
    }
}

//表单提交
function form_submit() {
    document.getElementById(tabFromId).submit();
}
function namepass_post(urlPath) {
    /*if (typeof(passwordId) != "undefined") {
        $("#" + passwordId).val(encryptByDES($("#" + passwordId).val()));
    }*/

    var dataesn=$('#' + tabFromId).serialize();
    if (typeof(passwordId) != "undefined") {
        var pass=$("#" + passwordId).val();
        var passmm=encryptByRSA(pass);

        pass=encodeURIComponent(pass);

        dataesn=dataesn.replace('j_password='+pass,'j_password='+passmm);

    }

    $.ajax({
        url: urlPath,
        type: "POST",
        cache: false,
        async: true,
        data: dataesn,
        success: function (data) {
            var view = data.view;
            if (data[LoginHandlerAUTHENTICATIONINFOKEY] != undefined) {

                /*var tt=$("#" + passwordId).val();
                $("#" + passwordId).val(decryptByDESModeEBC(tt));*/

                var resultMsgKey = data[LoginHandlerAUTHENTICATIONINFOKEY];
                var resultMsgType = 'info';
                setMsg(resultMsgType, resultMsgKey);
                setInfoOrErrorMsg(resultMsgType, resultMsgKey);
            }
            if (data[LoginHandlerAUTHENTICATIONERRORTIPKEY] != undefined) {

                /*var tt=$("#" + passwordId).val();
                $("#" + passwordId).val(decryptByDESModeEBC(tt));*/

                var resultMsgKey = data[LoginHandlerAUTHENTICATIONERRORTIPKEY];
                var resultMsgType = 'error';
                $(".modal").addClass("stepHide");
                $(".modalBody").addClass("stepHide");
                setMsg(resultMsgType, resultMsgKey);
                setInfoOrErrorMsg(resultMsgType, resultMsgKey);
            }

            //show view base view
            if (view) {
                if(!isNaN(Number(view))){ //判断是否是数字，如果是数字的话,就认为是二级的登录页面

                    if(view =="4"){ //二级短信
                        $("#fs4_username24").val(data.showViewExcepUsername);
                    }else if(view =="3"){//二级otp
                        $("#fs3_username23").val(data.showViewExcepUsername);
                    }else if(view =="1"){
                        $("#j_username21").val(data.showViewExcepUsername);
                    }else if(view =="10"){ //判断是否是E账通二维码的认证
                        $("#spAuthChainCode2"+view).val(data.currentAuChainCodeEx);
                        generateEpassQr(true);
                    }else if(view =="11"){
                        generateDingDingQr(true);
                    }else if(view=='12'){//判断是否是二级微信认证
                        generateWeChatQr(true);
                    }else if(view=='20'){//判断是否是二级微信认证
                        generateThirdAppQr(true);
                    }else if(view=='16'){//判断是否是二级指纹

                    }else if(view=='17'){//判断是否是二级虹膜

                    }else if(view=='18'){//判断是否是二级人脸

                    }

                    //防止弹窗的前面有生物识别的页面，先隐藏掉（）
                    $("#modalBodyCommon").addClass("stepHide");
                    $("#modalStepHideCommon").addClass("stepHide");
                    $("#pop"+prePopView+"LgView").addClass("stepHide");
                    //设置二级认证页面上，认证方式的认证链code
                    $("#spAuthChainCode2"+view).val(data.currentAuChainCodeEx);
                    $("#pop"+view+"LgView").removeClass("stepHide");

                    prePopView= view;//弹第二个弹窗时，把上一个（第一个弹窗）隐藏掉
                }  else if (view == "modify_password") {
                    //防止弹窗的前面有生物识别的页面，先隐藏掉（）
                    $("#modalBodyCommon").addClass("stepHide");
                    $("#modalStepHideCommon").addClass("stepHide");

                    $("#pop"+prePopView+"LgView").addClass("stepHide");
                    change_password_view(data);
                    prePopView = view;//弹第二个弹窗时，把上一个（第一个弹窗）隐藏掉

                } else if (view == "remind_password") {
                    //防止弹窗的前面有生物识别的页面，先隐藏掉（）
                    $("#modalBodyCommon").addClass("stepHide");
                    $("#modalStepHideCommon").addClass("stepHide");

                    $("#pop"+prePopView+"LgView").addClass("stepHide");
                    remind_password_view(data);

                    prePopView= view;//弹第二个弹窗时，把上一个（第一个弹窗）隐藏掉
                } else if (view == "bindCertUid") {
                    //防止弹窗的前面有生物识别的页面，先隐藏掉（）
                    $("#modalBodyCommon").addClass("stepHide");
                    $("#modalStepHideCommon").addClass("stepHide");
                    $("#pop"+prePopView+"LgView").addClass("stepHide");

                    bind_cert_view(data);
                    return;
                }else if (view == "biometrics") {
                    if (tabFromId == "authen4Form") {
                        $("#isPassSMSCheck").val("true");
                    }
                    if (tabFromId == "authen3Form") {
                        $("isPassOtpCheck").val("true");
                    }
                    $("#pop"+prePopView+"LgView").addClass("stepHide");
                    if(urlPath.indexOf("?")==-1){
                        change_biometrics_view(data.authList, urlPath+"?doBiomAuth=1");
                    } else{
                        change_biometrics_view(data.authList, urlPath+"&doBiomAuth=1");
                    }
                    // change_biometrics_view(data.authList, urlPath+'?doBiomAuth=1');
                    prePopView= view;//弹第二个弹窗时，把上一个（第一个弹窗）隐藏掉
                }else if (view == "frexcept") {
                    if (tabFromId == "authen4Form") {
                        $("#isPassSMSCheck").val("true");
                    }
                    if (tabFromId == "authen3Form") {
                        $("isPassOtpCheck").val("true");
                    }
                    $("#pop"+prePopView+"LgView").addClass("stepHide");
                    if(urlPath.indexOf("?")==-1){
                        change_biometrics_view(data.authList, urlPath+"?epassFrExcept=1");
                    } else{
                        change_biometrics_view(data.authList, urlPath+"&epassFrExcept=1");
                    }
                    prePopView= view;//弹第二个弹窗时，把上一个（第一个弹窗）隐藏掉
                }else if (view == "faceexcept") {
                    if (tabFromId == "authen4Form") {
                        $("#isPassSMSCheck").val("true");
                    }
                    if (tabFromId == "authen3Form") {
                        $("isPassOtpCheck").val("true");
                    }
                    $("#pop"+prePopView+"LgView").addClass("stepHide");
                    if(urlPath.indexOf("?")==-1){
                        change_biometrics_view(data.authList, urlPath+'?epassFaceExcept=1');
                    } else{
                        change_biometrics_view(data.authList, urlPath+'&epassFaceExcept=1');

                    }
                    prePopView= view;//弹第二个弹窗时，把上一个（第一个弹窗）隐藏掉
                }else if (view == "voiceexcept") {
                    if (tabFromId == "authen4Form") {
                        $("#isPassSMSCheck").val("true");
                    }
                    if (tabFromId == "authen3Form") {
                        $("isPassOtpCheck").val("true");
                    }
                    $("#pop"+prePopView+"LgView").addClass("stepHide");
                    if(urlPath.indexOf("?")==-1){
                        change_biometrics_view(data.authList, urlPath+'?epassVoiceExcept=1');
                    } else{
                        change_biometrics_view(data.authList, urlPath+'&epassVoiceExcept=1');

                    }

                    prePopView= view;//弹第二个弹窗时，把上一个（第一个弹窗）隐藏掉
                }else if (view == "gestureexcept") {
                    if (tabFromId == "authen4Form") {
                        $("#isPassSMSCheck").val("true");
                    }
                    if (tabFromId == "authen3Form") {
                        $("isPassOtpCheck").val("true");
                    }
                    $("#pop"+prePopView+"LgView").addClass("stepHide");
                    if(urlPath.indexOf("?")==-1){
                        change_biometrics_view(data.authList, urlPath+'?epassGestureExcept=1');
                    } else{
                        change_biometrics_view(data.authList, urlPath+'&epassGestureExcept=1');

                    }
                    // change_biometrics_view(data.authList, urlPath+"?epassGestureExcept=1");
                    prePopView= view;//弹第二个弹窗时，把上一个（第一个弹窗）隐藏掉
                } else if (view == "face") {
                    $("#pop"+prePopView+"LgView").addClass("stepHide");
                    change_biometrics_view("face", urlPath);
                    prePopView= view;//弹第二个弹窗时，把上一个（第一个弹窗）隐藏掉
                } else if (view == "voice") {
                    $("#pop"+prePopView+"LgView").addClass("stepHide");
                    change_biometrics_view("voice", urlPath);
                    prePopView= view;//弹第二个弹窗时，把上一个（第一个弹窗）隐藏掉
                } else if (view == "none") {
                    form_submit();
                } else if (view == "bindWechatUid") {
                    //防止弹窗的前面有生物识别的页面，先隐藏掉（）
                    $("#modalBodyCommon").addClass("stepHide");
                    $("#modalStepHideCommon").addClass("stepHide");

                    bind_wechat_view(data);
                    return;
                }else if (view == "certificationView") {
                    //防止弹窗的前面有生物识别的页面，先隐藏掉（）
                    $("#modalBodyCommon").addClass("stepHide");
                    $("#modalStepHideCommon").addClass("stepHide");

                    $("#spAuthChainCode14").val(data.currentAuChainCodeEx);
                    $("#userNameCerti").val(data.j_username);
                    certification_view(data);
                    return;
                }else if (view == "bindEyekeyUid") {
                    //防止弹窗的前面有生物识别的页面，先隐藏掉（）
                    $("#modalBodyCommon").addClass("stepHide");
                    $("#modalStepHideCommon").addClass("stepHide");

                    bind_eyekey_view(data);
                    return;
                }
            }
            /* if (view == "modify_password") {
                 $(".modal").addClass("stepHide");
                 $(".modalBody").addClass("stepHide");
                 $("#fs1_j_authMethodID").val(data.j_authMethodID);
                 $("#servletPath").val(data.servletPath);
                 change_password_view(data);
                 return;
             } else if (view == "remind_password") {
                 $(".modal").addClass("stepHide");
                 $(".modalBody").addClass("stepHide");
                 remind_password_view(data);
                 return;
             }*/
            if (data.loginFailed == "false") {
                $("#j_username").val(data.j_username);
                form_submit();
            }
        },
        error: function (date) {
        }
    });
}

function modifyPassword() {
    var authenTypes = $("#authenTypes").val() || '';

    if (validform().form()) {

        /* $("#fs1_password").val(encryptByDES($("#fs1_password").val()));
         $("#fs1_passwordNew").val(encryptByDES($("#fs1_passwordNew").val()));
         $("#fs1_passwordQr").val(encryptByDES($("#fs1_passwordQr").val()));*/

        var datamp= $('#modifyPwdForm').serialize();

        var fs1_password=$("#fs1_password").val();
        var fs1_passwordm=encryptByRSA(fs1_password);

        fs1_password=encodeURIComponent(fs1_password);

        datamp=datamp.replace('fs1_password='+fs1_password,'fs1_password='+fs1_passwordm);

        var fs1_passwordNew=$("#fs1_passwordNew").val();
        var fs1_passwordNewm=encryptByRSA(fs1_passwordNew);

        fs1_passwordNew=encodeURIComponent(fs1_passwordNew);

        datamp=datamp.replace('fs1_passwordNew='+fs1_passwordNew,'fs1_passwordNew='+fs1_passwordNewm);

        var fs1_passwordQr=$("#fs1_passwordQr").val();
        var fs1_passwordQrm=encryptByRSA(fs1_passwordQr);

        fs1_passwordQr=encodeURIComponent(fs1_passwordQr);

        datamp=datamp.replace('fs1_passwordQr='+fs1_passwordQr,'fs1_passwordQr='+fs1_passwordQrm);

        $.ajax({
            url: basePath + '/ModifyPassword?authenTypes=' + authenTypes + '&currentAuthen=' + currentAuthen,
            type: 'POST',
            data: datamp,
            beforeSend: function () {
                $("#modifyButton").text(I18NMessage.modifyPwdSubmittingTip);
                $("#modifyButton").attr("disabled", "disabled");
            },
            success: function (result) {
                if (result[LoginHandlerAUTHENTICATIONERRORTIPKEY] != undefined) {
                    var resultMsgKey = result[LoginHandlerAUTHENTICATIONERRORTIPKEY];
                    var resultMsgType = 'error';
                    /* $("#fs1_password").val(decryptByDESModeEBC($("#fs1_password").val()));
                     $("#fs1_passwordNew").val(decryptByDESModeEBC($("#fs1_passwordNew").val()));
                     $("#fs1_passwordQr").val(decryptByDESModeEBC($("#fs1_passwordQr").val()));*/

                    setInfoOrErrorMsgMiBao(resultMsgType, resultMsgKey);
                } else {
                    if (tabFromId == "authen10Form") {
                        //   qrEpassLogin($("#modifyUserName").val());
                        qrEpassLogin(10,false);
                    } else if (tabFromId == "authen11Form") {
                        // dingDingLoginAuth();
                        qrEpassLogin(11,false);
                    } else if(tabFromId == "authen12Form"){
                        //createWxQrCode();
                        qrEpassLogin(12,false);
                    }else if(tabFromId == "authen20Form"){
                        //createWxQrCode();
                        qrEpassLogin(20,false);
                    }else {
                        var passwordId;
                        var form = document.getElementById(tabFromId);
                        var inputs = form.getElementsByTagName('input');
                        for (var i = 0; i < inputs.length; i++) {
                            var inputName = inputs[i].name;
                            var inputId = inputs[i].id;
                            if (inputName == "j_password") {
                                passwordId = inputId;
                            }
                        }
                        $("#" + passwordId).val(result.new_password);
                        //validateLoginFields('authen1Form');
                        doSubmit('j_username');
                    }
                }

            },
            complete: function () {
                $("#modifyButton").text(I18NMessage.modifyPwdSubmitTip);
                setTimeout(function(){
                    $("#modifyButton").removeAttr("disabled");
                },1500);
            },
            error: function (result) {
                $("#modifyButton").text(I18NMessage.modifyPwdSubmitTip);
                $("#modifyButton").removeAttr("disabled");
            }
        })
    }
}

//密码提醒是否要跳过的逻辑
function cancelRestPassword(isModifyPwdFlag) {
    $.ajax({
        url: basePath + '/cancelPasswordRemind',
        type: 'POST',
        data:  $('#remindPwdForm').serialize(),
        async: false,
        success: function (data) {
            if(isModifyPwdFlag){
                remindModifyPassword();//跳到修改密码页
            }else{//跳过逻辑,直接进入系统
                if (tabFromId == "authen10Form") {
                    qrEpassLogin(10,false);
                } else if (tabFromId == "authen11Form") {
                    //  dingDingLoginAuth();
                    qrEpassLogin(11,false);
                }else if (tabFromId == "authen12Form") {
                    qrEpassLogin(12,false);
                }else if (tabFromId == "authen20Form") {
                    qrEpassLogin(20,false);
                } else {
                    doSubmit('j_username');
                }
            }

        },
        error: function (data) {
        },
        beforeSend: function (req) {
            document.getElementById('login-form-cancel').onclick = null;
            document.getElementById('login-form-submit').onclick = null;

        }

    })
}

function remindModifyPassword() {
	$("#pop4LgView").addClass("stepHide");
    var opAttr = "";
    var j_authMethodIdAttr = "";
    var j_usernameAttr = "";
    var show_usernameAttr = "";
    var servletPathAttr = "";
    opAttr = $("#opForRemindPwd").val();
    j_authMethodIdAttr = $("#remind_j_authMethodID").val();
    j_usernameAttr = $("#remind_j_username").val();
    show_usernameAttr = $("#remind_show_username").val();
    servletPathAttr = $("#remind_servletPath").val();
    $("#modifyUserName").val(show_usernameAttr);
    $("#fs1_j_authMethodID").val(j_authMethodIdAttr);
    $("#servletPath").val(servletPathAttr);
    $("#modifyPwdOp").val(opAttr);
    var isCheck
    if (document.getElementById("checkbox_remind").checked) {
        isCheck = "on";
        $("#checkbox_" + tabFromId).val(isCheck);
    }
    closeRemindPwd();
    var username = $("#j_username").val();
    $("#fs1_username").val(j_usernameAttr);
    $("#modifyUserName").val(j_usernameAttr);
    $("#fs1_username").attr("disabled", "disabled");
    $("#modifyModal").removeClass("stepHide");
    $("#loginFormWaringBox").hide();
    $("#infoMibaoDivMsg").parent().hide();
}

// 回显密码
function echoPassword(currentPasswordInputID) {
    if (currentPasswordInputID != '') {
        var passwordInput = $("#" + currentPasswordInputID);
        var passTxt = passwordInput.val();
        if (passTxt != "") {
            $(".passwordLayer").hide();
            passwordInput.val(passTxt).css("color", "#333333");
        } else {
            $(".passwordLayer").show();
        }
    }
}
//关闭弹窗
/*function closeModal() {
    $(".modal").addClass("stepHide");
}*/
function closeRemindPwd() {
    $("#isPassOtpCheck").val("");
    $("#isPassSMSCheck").val("");
    $("#remindPwdModal").addClass("stepHide");//隐藏弹窗
    $("#loginFormWaringBox").show();
    $("html,body").css({overflow: "auto"}); //启用滚动条
};

$(function () {
    $(".closeBt").click(function () {
        // $(this).parent().css("visibility", "hidden");
        $(this).parent().css("display", "none");
    });

    $("#authenCloseBt").click(function () {
        $(this).parent().hide();
    });

    $(".icoDel").click(function () {
        $(this).siblings("input").focus().val("");
    });

    $(".icoLook").click(function () {
        var pwdCtl = $(this).siblings(".inputLogin");
        var inputType = pwdCtl.attr("type");
        if (inputType == "text") {
            pwdCtl.attr("type", "password")
        } else if (inputType == "password") {
            pwdCtl.attr("type", "text")
        }
    });

    // login input
    $(".icoDel").click(function () {
        $(this).siblings("input").focus().val("");
    });
    $(".passwordLayer").click(function () {
        $(this).hide();
        $(this).siblings(".inputLogin").focus();
    });
});

//输入框获取焦点
function getFocus(usernameInputId, smsCheckcodeOrOtpInputID, currentAuthMethodIDTmp, authenticationErrorTipKey, authenticatedFlag, authenticatedUsername) {


    var isCodeDisplay = false;
    var tabID = "tab" + currentAuthMethodIDTmp + "Con";
    var _div = document.getElementById(tabID);

    /** 首次或切换tab页、认证未通过，跳转到认证登录页面 */
    if (authenticationErrorTipKey != 'login.form.error.checkCodeFailed') { // 1、首次或切换tab页时，跳转到认证登录页面；2、验证码校验正确，其他校验未通过跳转回认证登录页面
        if (authenticationErrorTipKey == 'login.form.error.smsCheckCode.invalidNumber' || authenticationErrorTipKey == 'login.form.error.otpCode.invalidNumber') { // 短信验证码或动态验证码错误
            var tmpVal = $("#" + smsCheckcodeOrOtpInputID).val();
            $("#" + smsCheckcodeOrOtpInputID).val("").focus().val(tmpVal);
            $("#" + usernameInputId).css("color", "#333333");
        } else { // 1、首次或切换tab页；2、用户名或密码错误
            var tmpVal = $("#" + usernameInputId).val();
            if ($("#" + usernameInputId).val() == G_MAIN_USERNAME_TIP) {
                tmpVal = "";
            }
            $("#" + usernameInputId).val("").focus().val(tmpVal);
            $("#" + usernameInputId).css("color", "#333333");
        }
    } else { // 验证码校验错误
        if (smsCheckcodeOrOtpInputID != '') { // 短信验证码或otp方式认证时，当验证码校验失败，默认焦点落在动态验证码或短信验证码输入框内
            var tmpVal = $("#" + smsCheckcodeOrOtpInputID).val();
            $("#" + smsCheckcodeOrOtpInputID).val("").focus().val(tmpVal);
            $("#" + usernameInputId).css("color", "#333333");
        } else {
            isCodeDisplay = true;
        }
    }

    return isCodeDisplay;
}
