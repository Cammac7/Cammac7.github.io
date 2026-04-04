function Banner() {
	
    var keyword = "Interaction";
    var keyword2 = "Designer";
    var canvas;
	var context;
	
	var bgCanvas;
	var bgContext;
	
	var denseness = 10;
    var dotRadius = 4;

    //Bool to check if a resize has occured
    //var resized = false;
	
	//Each particle/icon
	var parts = [];
    var coords =[];
	
	var mouse = {x:-100,y:-100};
	var mouseOnScreen = false;
	
	//var itercount = 0;
	var itertot = 40;
    
    //Get the scrollbox width and height
    
    
    /*^^&&var sbox = document.getElementById("scrollbox");
    var scrollrect = sbox.getBoundingClientRect();*/
    
    var cwidth = $(window).width();
    var cheight = $(window).height();

    //var rect = svgtightbox.getBoundingClientRect();




    
	this.initialize = function(canvas_id){
		canvas = document.getElementById(canvas_id);
		context = canvas.getContext('2d');
		
		canvas.width = cwidth;
		canvas.height = cheight;
		
		bgCanvas = document.createElement('canvas');
		bgContext = bgCanvas.getContext('2d');
		
		bgCanvas.width = cwidth;
		bgCanvas.height = cheight;
        
		canvas.addEventListener('mousemove', MouseMove, false);
		canvas.addEventListener('mouseout', MouseOut, false);
        canvas.addEventListener('touchstart', TouchMove, {passive: false});
        canvas.addEventListener('touchmove', TouchMove, {passive: false});
        canvas.addEventListener('touchend', MouseOut, false);
        
        var lastWidth = cwidth;
        $(window).on('resize', function(){
            if ($(window).width() === lastWidth) return;
            lastWidth = $(window).width();
            clearTimeout(window.resizeEvt);
            window.resizeEvt = setTimeout(resizeCanvas, 250);
        });
        
		start();
        setInterval( update, 40 );
	}
	
	var start = function(){
		bgContext.fillStyle = "#333";
        bgContext.fontWeight = "300";
        var fontSize = Math.min(Math.floor(cheight * 0.13), Math.floor(cwidth * 0.19));
        denseness = Math.max(5, Math.floor(fontSize / 12));
        dotRadius = Math.max(2, Math.floor(denseness * 0.4));
		bgContext.font = fontSize + 'px Arial';

        bgContext.fillText(keyword, Math.floor(cwidth * 0.04), Math.floor(cheight * 0.33));
        bgContext.fillText(keyword2, Math.floor(cwidth * 0.04), Math.floor(cheight * 0.33) + Math.floor(fontSize * 1.35));
        
        
        /*
        //Fun Circles in about section
        for(d=0; d < 10; d++){
            bgContext.beginPath();
            //bgContext.fillRect(Math.random() * document.getElementById('about').offsetWidth,(Math.random() * document.getElementById('about').offsetHeight)+aboutTop,20,20);
            bgContext.arc(Math.random() * document.getElementById('about').offsetWidth, (Math.random() * document.getElementById('about').offsetHeight)+aboutTop, 50, 0, 2 * Math.PI);
            bgContext.fill();
            bgContext.stroke();
        }*/
        
		clear();	
		getCoords();
        
        for (var i = 0; i < coords.length; i++){
            drawCircle(coords[i].x,coords[i].y);
        }
	}
	
	var getCoords = function(){
		var imageData, pixel, height, width;
		
		imageData = bgContext.getImageData(0, 0, canvas.width, canvas.height);
		
		// quickly iterate over all pixels - leaving density gaps
	    for(height = 0; height < bgCanvas.height; height += denseness){
            for(width = 0; width < bgCanvas.width; width += denseness){   
               pixel = imageData.data[((width + (height * bgCanvas.width)) * 4) - 1];
                  //Pixel is black from being drawn on. 
                  if(pixel == 255) {
                    //drawCircle(width, height);
                    coords.push(
                        {
                         x: width, //goal position   0xaaaaaa 0x111111
                         y: height
                        }
                    )
                  }
            }
        }
        
        //setInterval( update, 40 );
	}
	
	var drawCircle = function(x, y){
		
		var startx = (Math.random() * canvas.width);
		var starty = (Math.random() * canvas.height);
        
        var itercount = 0;
        
		var velx = (x - startx) / itertot;
		var vely = (y - starty) / itertot;	
        var mycolors = ['#6D18B2', '#23CE6B', '#0000E5','#FF1053', '#FFA400'];
		
		parts.push(
			{
             //c: '#' + (Math.random() * 0x949494 + 0xaaaaaa | 0).toString(16),
             c: mycolors[Math.floor(Math.random() * mycolors.length)],
			 x: x, //goal position   0xaaaaaa 0x111111
			 y: y,
			 x2: startx, //start position
			 y2: starty,
			 r: true, //Released (to fly free!)
			 v:{x:velx , y: vely},
             i: itercount, //count
             o: false //particle is off screen
			}
		)
	}
		
	var update = function(){
		var i, dx, dy, sqrDist, scale;
		//itercount++;
		clear();
        //context.fillStyle = "#000000";
        //context.fillText(keyword, 85, 275);
        //fitTextOnCanvas("context", keyword, "Quicksand", 85, 275);
		for (i = 0; i < parts.length; i++){
            parts[i].i++;
			//If the dot has been released
			if (parts[i].r == true){
				//Fly into infinity!!
				parts[i].x2 += parts[i].v.x;
		        parts[i].y2 += parts[i].v.y;
			//Perhaps I should check if they are out of screen... and kill them?
			}
                
			if (parts[i].i == itertot){
				parts[i].v = {x:(Math.random() * 6) * 2 - 6 , y:(Math.random() * 6) * 2 - 6};
				parts[i].r = false;
			}
            
            
	       //Redraw new circle for position if old circle has left canvas
            //Collapses page if you do window.width instead of doc. Problem.
            if ((parts[i].x2 > cwidth) || (parts[i].x2 < 0) || (parts[i].y2 > cheight) || (parts[i].y2 < 0)){
                if(parts[i].o == false){
                    //figure out how to REPLACE circle instead of adding new one (save memory)
                    drawCircle(parts[i].x, parts[i].y);
                    parts[i].o = true;
                }
            }
            
			//Look into using svg, so there is no mouse tracking.
			//Find distance from mouse/draw!
			dx = parts[i].x - mouse.x;
	        dy = parts[i].y - mouse.y;
	        sqrDist =  Math.sqrt(dx*dx + dy*dy);
			
			if (sqrDist < 20){
				parts[i].r = true;
			} 			

			//Draw the circle
			context.fillStyle = parts[i].c;
			context.beginPath();
			context.arc(parts[i].x2, parts[i].y2, dotRadius, 0, Math.PI*2, true);
			context.closePath();
	    	context.fill();	
				
		}	
	}
	
    
	var MouseMove = function(e) {
	    if (e.offsetX || e.offsetX == 0) {
	    	//Reset particle positions
	    	mouseOnScreen = true;
	    	
                //use offsetX instead of layerX for Firefox
                //why was that working for Chrome?
	        mouse.x = e.offsetX;
	        mouse.y = e.offsetY - canvas.offsetTop;
	    }
	}
	
	var MouseOut = function(e) {
		mouseOnScreen = false;
		mouse.x = -100;
		mouse.y = -100;
	}

    var TouchMove = function(e) {
        e.preventDefault();
        var touch = e.touches[0];
        var rect = canvas.getBoundingClientRect();
        mouseOnScreen = true;
        mouse.x = touch.clientX - rect.left;
        mouse.y = touch.clientY - rect.top;
    }
	
	//Clear the on screen canvas
	var clear = function(){
        /*var my_gradient = context.createLinearGradient(0, 0, 0, 500);
        my_gradient.addColorStop(0, "black");
        my_gradient.addColorStop(1, "white");*/
		context.fillStyle = "#FFFFFF";
		context.beginPath();
  		context.rect(0, 0, canvas.width, canvas.height);
 		context.closePath();
 		context.fill();
	}
    
    function resizeCanvas(){
        cwidth = $(window).width();
        cheight = $(window).height();
        canvas.width = cwidth;
        canvas.height = cheight;
        bgCanvas.width = cwidth;
        bgCanvas.height = cheight;
        context.clearRect(0, 0, canvas.width, canvas.height);
        bgContext.clearRect(0, 0, bgCanvas.width, bgCanvas.height);
        coords = [];
        parts = [];
        start();
    }
    
    
    /*function fitTextOnCanvas(contexttype, text, font, xPosition, yPosition) {
        // start with a large font size
        var fontsize = 200;
            do {
                fontsize--;
                bgContext.font = fontsize+"px"+" "+font;
            } while (bgContext.measureText(text).width > canvas.width*.9)
            // draw the text
            bgContext.fillText(text, xPosition, yPosition);
       // }
    }*/
    
}
document.getElementById("loadButton").onclick=function(){
    document.getElementById("loader-wrapper").style.display="none";
    var banner = new Banner();
    banner.initialize("canvas");
}